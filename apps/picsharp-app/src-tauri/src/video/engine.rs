use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{
    path::{Path, PathBuf},
    process::Stdio,
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc,
    },
    time::Duration,
};
use tokio::{
    io::{AsyncBufReadExt, AsyncReadExt, BufReader},
    process::Command,
};

pub type Cancel = Arc<AtomicBool>;
pub const CANCELLED: &str = "已取消，未完成的文件已清理。";
pub const EXTENSIONS: &[&str] = &[
    "mp4", "mov", "m4v", "mkv", "webm", "avi", "mpg", "mpeg", "mts", "m2ts", "ts", "wmv", "flv",
    "3gp", "ogv",
];

#[derive(Clone, Copy, Debug, Default, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum Preset {
    #[default]
    Compact,
    Balanced,
    Compatible,
}

/// Full user-controlled encoding configuration. Owned by the frontend
/// settings store and passed along with every compression job.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "snake_case", default)]
pub struct VideoSettings {
    pub container: String,    // mp4 | mov | mkv | webm
    pub codec: String,        // h264 | hevc | av1 | vp9
    pub quality_mode: String, // crf | bitrate
    pub crf: f64,
    pub bitrate_kbps: u64,
    pub framerate: f64, // 0 keeps the source framerate
    pub resolution: String, // source | 1080p | 720p | 480p
    pub rotation: String,   // 0 | 90 | 180 | 270
    pub aspect: String,     // source | 16:9 | 9:16 | 1:1 | 4:3 | 3:4
    pub crop_position: Option<[f64; 2]>,
    pub audio: String,      // auto | aac192 | aac128 | mute
    pub speed: String,      // slow | medium | fast
    pub custom_args: String, // when set, replaces every generated argument
}

impl Default for VideoSettings {
    fn default() -> Self {
        Self {
            container: "mp4".into(),
            codec: "av1".into(),
            quality_mode: "crf".into(),
            crf: 35.0,
            bitrate_kbps: 2000,
            framerate: 0.0,
            resolution: "source".into(),
            rotation: "0".into(),
            aspect: "source".into(),
            crop_position: None,
            audio: "auto".into(),
            speed: "medium".into(),
            custom_args: String::new(),
        }
    }
}

impl VideoSettings {
    pub fn from_preset(preset: Preset) -> Self {
        match preset {
            Preset::Compact => Self {
                codec: "av1".into(),
                crf: 47.0,
                ..Self::default()
            },
            Preset::Balanced => Self {
                codec: "av1".into(),
                crf: 35.0,
                ..Self::default()
            },
            Preset::Compatible => Self {
                codec: "h264".into(),
                crf: 28.0,
                speed: "slow".into(),
                ..Self::default()
            },
        }
    }

    pub fn output_extension(&self) -> &str {
        match self.container.as_str() {
            "mov" => "mov",
            "mkv" => "mkv",
            "webm" => "webm",
            _ => "mp4",
        }
    }

    pub fn validate(&self) -> Result<(), String> {
        if !matches!(self.output_extension(), "mp4" | "mov" | "mkv" | "webm") {
            return Err("不支持的视频容器格式。".into());
        }
        if !matches!(self.codec.as_str(), "h264" | "hevc" | "av1" | "vp9") {
            return Err("不支持的视频编码。".into());
        }
        // Custom arguments replace the generated encoder entirely, so the
        // container/codec combination no longer matters.
        if self.custom_args.trim().is_empty()
            && self.output_extension() == "webm"
            && matches!(self.codec.as_str(), "h264" | "hevc")
        {
            return Err(
                "WebM 容器不支持 H.264/H.265，请改用 MP4/MKV，或把编码切换为 AV1/VP9。".into(),
            );
        }
        if self.quality_mode == "bitrate" && self.bitrate_kbps == 0 {
            return Err("目标码率不能为 0，请填写有效的 kbps 数值。".into());
        }
        Ok(())
    }

    fn resolution_target(&self) -> Option<u32> {
        match self.resolution.as_str() {
            "2160p" => Some(2160),
            "1440p" => Some(1440),
            "1080p" => Some(1080),
            "720p" => Some(720),
            "480p" => Some(480),
            _ => None,
        }
    }

    /// Encoder and quality arguments for the configured codec.
    pub fn encoder_args(&self, info: &MediaInfo) -> Vec<String> {
        let speed = match self.speed.as_str() {
            "slow" => 0usize,
            "fast" => 2,
            _ => 1,
        };
        let bitrate = format!("{}k", self.bitrate_kbps);
        let mut args: Vec<String> = Vec::new();
        match self.codec.as_str() {
            "h264" | "hevc" => {
                let encoder = if self.codec == "h264" { "libx264" } else { "libx265" };
                args.extend(strings(&["-c:v", encoder]));
                args.extend(strings(&["-preset", ["slow", "medium", "fast"][speed]]));
                if self.quality_mode == "bitrate" {
                    args.extend(strings(&["-b:v", &bitrate]));
                } else {
                    let crf = self.crf.clamp(0.0, 51.0) as i32;
                    args.extend(strings(&["-crf", &crf.to_string()]));
                }
                args.extend(strings(&["-pix_fmt", "yuv420p"]));
            }
            "vp9" => {
                args.extend(strings(&["-c:v", "libvpx-vp9"]));
                args.extend(strings(&["-deadline", "good", "-cpu-used", &["2", "4", "5"][speed]]));
                if self.quality_mode == "bitrate" {
                    args.extend(strings(&["-b:v", &bitrate]));
                } else {
                    let crf = self.crf.clamp(0.0, 63.0) as i32;
                    args.extend(strings(&["-crf", &crf.to_string(), "-b:v", "0"]));
                }
                args.extend(strings(&["-pix_fmt", "yuv420p", "-row-mt", "1"]));
            }
            _ => {
                // AV1 / libsvtav1
                args.extend(strings(&["-c:v", "libsvtav1"]));
                args.extend(strings(&["-preset", &["4", "6", "9"][speed]]));
                if self.quality_mode == "bitrate" {
                    args.extend(strings(&["-b:v", &bitrate]));
                } else {
                    let crf = self.crf.clamp(0.0, 63.0) as i32;
                    args.extend(strings(&["-crf", &crf.to_string()]));
                }
                args.extend(strings(&["-pix_fmt", "yuv420p10le"]));
                // SVT >= 2.3 uses parallelism levels, not CPU counts. Keep CRF,
                // preset and lookahead unchanged; lower parallelism only costs time.
                let lp = if info.width.saturating_mul(info.height) > 1920 * 1080 {
                    "lp=2"
                } else {
                    "lp=3"
                };
                args.extend(strings(&["-svtav1-params", lp]));
            }
        }
        args
    }

    /// Filter chain: rotation, crop to the target aspect ratio, then a
    /// scale that caps the shorter edge (never upscales, keeps even
    /// dimensions). Falls back to the odd-dimension pad when nothing applies.
    pub fn filter_args(&self, info: &MediaInfo) -> Vec<String> {
        let mut filters: Vec<String> = Vec::new();
        match self.rotation.as_str() {
            "90" => filters.push("transpose=1".into()),
            "180" => filters.push("transpose=1,transpose=1".into()),
            "270" => filters.push("transpose=2".into()),
            _ => {}
        }
        if let Some((ratio, inverse)) = aspect_fraction(&self.aspect) {
            let mut crop = format!(
                "crop=min(iw\\,ih*{ratio}):min(iw*{inverse}\\,ih)"
            );
            if let Some([x, y]) = self.crop_position {
                let x = x.clamp(0.0, 1.0);
                let y = y.clamp(0.0, 1.0);
                crop.push_str(&format!(":(in_w-out_w)*{x}:(in_h-out_h)*{y}"));
            }
            filters.push(crop);
        }
        let mut scaled = false;
        if let Some(target) = self.resolution_target() {
            let expression = format!(
                "scale=trunc(min(1\\,{t}/min(iw\\,ih))*iw/2)*2:trunc(min(1\\,{t}/min(iw\\,ih))*ih/2)*2",
                t = target
            );
            filters.push(expression);
            scaled = true;
        }
        if filters.is_empty() {
            if info.width % 2 != 0 || info.height % 2 != 0 {
                strings(&["-vf", "pad=ceil(iw/2)*2:ceil(ih/2)*2"])
            } else {
                Vec::new()
            }
        } else {
            // Rotation and crop can leave odd dimensions (yuv420p encoders
            // require even); the scale filter already rounds to even, so only
            // the unscaled chain needs the pad. It is a no-op on even sizes.
            if !scaled {
                filters.push("pad=ceil(iw/2)*2:ceil(ih/2)*2".into());
            }
            strings(&["-vf", &filters.join(",")])
        }
    }

    /// Per-stream audio arguments. WebM only accepts Opus/Vorbis, so AAC
    /// requests are mapped to Opus for that container.
    pub fn audio_args(&self, info: &MediaInfo) -> Vec<String> {
        if self.audio == "mute" {
            return strings(&["-an"]);
        }
        let webm = self.output_extension() == "webm";
        let mut args: Vec<String> = Vec::new();
        for (index, codec) in info.audio.iter().enumerate() {
            let (encoder, bitrate) = match (self.audio.as_str(), webm) {
                ("aac192", false) => ("aac", "192k"),
                ("aac128", false) => ("aac", "128k"),
                ("aac192", true) => ("libopus", "160k"),
                ("aac128", true) => ("libopus", "96k"),
                // auto: copy AAC when the container accepts it
                (_, false) if codec == "aac" => ("copy", ""),
                (_, false) => ("aac", "192k"),
                (_, true) => ("libopus", "128k"),
            };
            args.extend(strings(&[&format!("-c:a:{index}"), encoder]));
            if !bitrate.is_empty() {
                args.extend(strings(&[&format!("-b:a:{index}"), bitrate]));
            }
        }
        args
    }

    /// Framerate and muxer arguments.
    pub fn muxer_args(&self) -> Vec<String> {
        let mut args: Vec<String> = Vec::new();
        if self.framerate > 0.0 {
            args.extend(strings(&["-r", &format!("{}", self.framerate)]));
        } else {
            args.extend(strings(&["-fps_mode", "passthrough"]));
        }
        if matches!(self.output_extension(), "mp4" | "mov") {
            args.extend(strings(&["-movflags", "+faststart"]));
        }
        args
    }

    /// User-provided extra arguments, appended verbatim before the output.
    pub fn custom_args(&self) -> Vec<String> {
        split_args(&self.custom_args)
    }
}

/// (ratio, inverse) as ffmpeg expression fractions for a named aspect.
fn aspect_fraction(aspect: &str) -> Option<(&'static str, &'static str)> {
    match aspect {
        "16:9" => Some(("16/9", "9/16")),
        "9:16" => Some(("9/16", "16/9")),
        "1:1" => Some(("1", "1")),
        "4:3" => Some(("4/3", "3/4")),
        "3:4" => Some(("3/4", "4/3")),
        _ => None,
    }
}

/// Splits an argument string on whitespace, respecting double quotes.
fn split_args(input: &str) -> Vec<String> {
    let mut out = Vec::new();
    let mut current = String::new();
    let mut quoted = false;
    for ch in input.chars() {
        match ch {
            '"' => quoted = !quoted,
            c if c.is_whitespace() && !quoted => {
                if !current.is_empty() {
                    out.push(std::mem::take(&mut current));
                }
            }
            c => current.push(c),
        }
    }
    if !current.is_empty() {
        out.push(current);
    }
    out
}

impl Preset {
    fn args(self, info: &MediaInfo) -> Vec<String> {
        let args = match self {
            Self::Compatible => vec![
                "-c:v", "libx264", "-preset", "slow", "-crf", "28", "-pix_fmt", "yuv420p",
                "-threads", "8",
            ],
            _ => vec![
                "-c:v",
                "libsvtav1",
                "-preset",
                "6",
                "-crf",
                if self == Self::Compact { "47" } else { "35" },
                "-pix_fmt",
                "yuv420p10le",
                "-svtav1-params",
                // SVT >= 2.3 uses parallelism levels, not CPU counts. Keep CRF,
                // preset and lookahead unchanged; lower parallelism only costs time.
                if info.width.saturating_mul(info.height) > 1920 * 1080 {
                    "lp=2"
                } else {
                    "lp=3"
                },
            ],
        };
        args.into_iter().map(str::to_owned).collect()
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct MediaInfo {
    pub duration: f64,
    pub width: u64,
    pub height: u64,
    pub fps: f64,
    pub video_index: u64,
    pub audio: Vec<String>,
    pub hdr: bool,
}
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct Progress {
    pub fraction: f64,
    pub seconds: f64,
    pub speed: f64,
    pub remaining: Option<f64>,
}
impl Progress {
    pub fn parse(&mut self, line: &str, duration: f64) -> bool {
        if let Some((key, value)) = line.trim().split_once('=') {
            let number = value
                .trim()
                .trim_end_matches('x')
                .parse::<f64>()
                .ok()
                .filter(|n| n.is_finite() && *n >= 0.0)
                .unwrap_or(0.0);
            match key {
                "out_time_us" => self.seconds = number / 1_000_000.0,
                "speed" => self.speed = number,
                "progress" => {
                    self.fraction = (self.seconds / duration).clamp(0.0, 0.99);
                    self.remaining =
                        (self.speed > 0.0).then(|| (duration - self.seconds).max(0.0) / self.speed);
                    return true;
                }
                _ => {}
            }
        }
        false
    }
}
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Output {
    pub path: PathBuf,
    pub bytes: u64,
    pub elapsed: f64,
    pub log: PathBuf,
    #[serde(default)]
    pub stamp: Option<super::retention::OutputStamp>,
    #[serde(default)]
    pub protection_checked: bool,
}
#[derive(Clone)]
pub struct Engine {
    pub ffmpeg: PathBuf,
    pub ffprobe: PathBuf,
}

pub async fn cancelled(cancel: &Cancel) {
    while !cancel.load(Ordering::SeqCst) {
        tokio::time::sleep(Duration::from_millis(80)).await;
    }
}
fn check_cancel(cancel: &Cancel) -> Result<(), String> {
    if cancel.load(Ordering::SeqCst) {
        Err(CANCELLED.into())
    } else {
        Ok(())
    }
}
fn command(path: &Path) -> Command {
    let mut cmd = Command::new(path);
    cmd.stdin(Stdio::null()).kill_on_drop(true);
    #[cfg(target_os = "windows")]
    cmd.creation_flags(0x08000000); // CREATE_NO_WINDOW
    cmd
}
async fn capture(path: &Path, args: &[String], cancel: &Cancel) -> Result<Vec<u8>, String> {
    check_cancel(cancel)?;
    let mut cmd = command(path);
    let mut child = cmd
        .args(args)
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|e| format!("无法启动视频引擎：{e}"))?;
    let mut stdout = child.stdout.take().ok_or("无法读取视频引擎输出。")?;
    let mut bytes = Vec::new();
    let status = tokio::select! {
        _ = cancelled(cancel) => {
            let _ = child.kill().await;
            return Err(CANCELLED.into());
        },
        result = tokio::time::timeout(Duration::from_secs(30), async {
            let (_, status) = tokio::try_join!(stdout.read_to_end(&mut bytes), child.wait())?;
            Ok::<_, std::io::Error>(status)
        }) => match result {
            Ok(Ok(status)) => status,
            error => {
                let _ = child.kill().await;
                return Err(match error {
                    Ok(Err(error)) => error.to_string(),
                    _ => "读取视频超时，请检查文件是否完整或磁盘是否可访问。".into(),
                });
            }
        }
    };
    if !status.success() {
        return Err("无法读取视频，请检查文件是否完整、格式是否受支持。".into());
    }
    Ok(bytes)
}
fn strings(args: &[&str]) -> Vec<String> {
    args.iter().map(|s| s.to_string()).collect()
}
fn number(value: &Value) -> Option<f64> {
    value
        .as_f64()
        .or_else(|| value.as_str()?.parse().ok())
        .filter(|n| n.is_finite())
}

pub fn parse_info(root: &Value) -> Result<MediaInfo, String> {
    let streams = root["streams"].as_array().ok_or("无法读取视频流。")?;
    let v = streams
        .iter()
        .find(|s| {
            s["codec_type"] == "video"
                && s["disposition"]["attached_pic"].as_u64().unwrap_or(0) == 0
        })
        .ok_or("文件中没有可压缩的视频画面。")?;
    let duration = number(&v["duration"])
        .filter(|d| *d > 0.0)
        .or_else(|| number(&root["format"]["duration"]))
        .unwrap_or(0.0);
    let mut width = v["width"].as_u64().unwrap_or(0);
    let mut height = v["height"].as_u64().unwrap_or(0);
    if duration <= 0.0 || width == 0 || height == 0 {
        return Err("无法确定视频时长或尺寸。".into());
    }
    let side = v["side_data_list"].as_array().cloned().unwrap_or_default();
    let rotation = side
        .iter()
        .find_map(|s| number(&s["rotation"]))
        .or_else(|| number(&v["tags"]["rotate"]))
        .unwrap_or(0.0);
    if (rotation.round() as i64).abs() % 180 == 90 {
        std::mem::swap(&mut width, &mut height);
    }
    let rate = v["avg_frame_rate"].as_str().unwrap_or("0/1");
    let fps = rate
        .split_once('/')
        .and_then(|(n, d)| Some(n.parse::<f64>().ok()? / d.parse::<f64>().ok()?))
        .filter(|n| n.is_finite() && *n >= 0.0)
        .unwrap_or(0.0);
    let transfer = v["color_transfer"].as_str().unwrap_or("");
    let hdr = ["smpte2084", "arib-std-b67"].contains(&transfer)
        || side.iter().any(|s| {
            let kind = s["side_data_type"].as_str().unwrap_or("").to_lowercase();
            kind.contains("dovi")
                || kind.contains("dolby vision")
                || kind.contains("mastering display")
                || kind.contains("content light")
                || kind.contains("hdr")
        });
    Ok(MediaInfo {
        duration,
        width,
        height,
        fps,
        video_index: v["index"].as_u64().unwrap_or(0),
        hdr,
        audio: streams
            .iter()
            .filter(|s| s["codec_type"] == "audio")
            .map(|s| s["codec_name"].as_str().unwrap_or("unknown").to_owned())
            .collect(),
    })
}

pub fn encode_args(input: &Path, temp: &Path, info: &MediaInfo, preset: Preset) -> Vec<String> {
    let mut args = strings(&[
        "-hide_banner",
        "-nostdin",
        "-n",
        "-threads",
        "2",
        "-filter_threads",
        "2",
        "-protocol_whitelist",
        "file,pipe",
        "-i",
    ]);
    args.push(input.to_string_lossy().into_owned());
    args.extend(strings(&[
        "-map",
        &format!("0:{}", info.video_index),
        "-map",
        "0:a?",
        "-map_metadata",
        "-1",
        "-map_chapters",
        "-1",
        "-sn",
        "-dn",
    ]));
    args.extend(preset.args(info));
    if info.width % 2 != 0 || info.height % 2 != 0 {
        args.extend(strings(&["-vf", "pad=ceil(iw/2)*2:ceil(ih/2)*2"]));
    }
    for (index, codec) in info.audio.iter().enumerate() {
        args.extend(strings(&[
            &format!("-c:a:{index}"),
            if codec == "aac" { "copy" } else { "aac" },
        ]));
        if codec != "aac" {
            args.extend(strings(&[&format!("-b:a:{index}"), "192k"]));
        }
    }
    args.extend(strings(&[
        "-fps_mode",
        "passthrough",
        "-movflags",
        "+faststart",
        "-progress",
        "pipe:1",
        "-nostats",
    ]));
    args.push(temp.to_string_lossy().into_owned());
    args
}

/// Assembles the ffmpeg command from the full user-controlled settings.
/// When custom args are set they REPLACE every generated argument (maps,
/// encoder, filters, audio, muxer) — only the input, progress reporting and
/// output path stay managed.
pub fn encode_args_with_settings(
    input: &Path,
    temp: &Path,
    info: &MediaInfo,
    settings: &VideoSettings,
) -> Vec<String> {
    let mut args = strings(&[
        "-hide_banner",
        "-nostdin",
        "-n",
        "-threads",
        "2",
        "-filter_threads",
        "2",
        "-protocol_whitelist",
        "file,pipe",
        "-i",
    ]);
    args.push(input.to_string_lossy().into_owned());
    if settings.custom_args.trim().is_empty() {
        args.extend(strings(&[
            "-map",
            &format!("0:{}", info.video_index),
            "-map",
            "0:a?",
            "-map_metadata",
            "-1",
            "-map_chapters",
            "-1",
            "-sn",
            "-dn",
        ]));
        args.extend(settings.encoder_args(info));
        args.extend(settings.filter_args(info));
        args.extend(settings.audio_args(info));
        args.extend(settings.muxer_args());
    } else {
        args.extend(settings.custom_args());
    }
    args.extend(strings(&["-progress", "pipe:1", "-nostats"]));
    args.push(temp.to_string_lossy().into_owned());
    args
}

pub struct TempFile(pub PathBuf);
impl Drop for TempFile {
    fn drop(&mut self) {
        let _ = std::fs::remove_file(&self.0);
    }
}

impl Engine {
    pub async fn check(&self) -> Result<(), String> {
        let cancel = Arc::new(AtomicBool::new(false));
        let bytes = capture(
            &self.ffmpeg,
            &strings(&["-hide_banner", "-encoders"]),
            &cancel,
        )
        .await?;
        let encoders = String::from_utf8_lossy(&bytes);
        if !encoders.contains("libsvtav1") || !encoders.contains("libx264") {
            return Err("FFmpeg 缺少 libsvtav1 或 libx264 编码器，请使用完整的视频引擎。".into());
        }
        capture(&self.ffprobe, &strings(&["-version"]), &cancel).await?;
        Ok(())
    }
    pub async fn inspect(&self, path: &Path, cancel: &Cancel) -> Result<MediaInfo, String> {
        if !path.is_file() {
            return Err("视频不存在或不是本机文件。".into());
        }
        let mut args = strings(&[
            "-v",
            "error",
            "-protocol_whitelist",
            "file,pipe",
            "-show_streams",
            "-show_format",
            "-of",
            "json",
        ]);
        args.push(path.to_string_lossy().into_owned());
        let data = capture(&self.ffprobe, &args, cancel).await?;
        parse_info(&serde_json::from_slice(&data).map_err(|e| e.to_string())?)
    }
    pub async fn thumbnail(
        &self,
        path: &Path,
        info: &MediaInfo,
        output: &Path,
        cancel: &Cancel,
    ) -> Result<(), String> {
        let mut args = strings(&[
            "-hide_banner",
            "-v",
            "error",
            "-nostdin",
            "-y",
            "-threads",
            "1",
            "-filter_threads",
            "1",
            "-protocol_whitelist",
            "file,pipe",
            "-i",
        ]);
        args.push(path.to_string_lossy().into_owned());
        args.extend(strings(&[
            "-map",
            &format!("0:{}", info.video_index),
            "-frames:v",
            "1",
            "-vf",
            "scale=320:240:force_original_aspect_ratio=decrease",
            "-update",
            "1",
            "-threads",
            "1",
            "-c:v",
            "mjpeg",
            "-f",
            "image2",
        ]));
        args.push(output.to_string_lossy().into_owned());
        capture(&self.ffmpeg, &args, cancel).await.map(|_| ())
    }
    pub async fn compress(
        &self,
        input: &Path,
        directory: &Path,
        logs: &Path,
        id: &str,
        settings: &VideoSettings,
        cancel: &Cancel,
        progress: impl Fn(Progress),
    ) -> Result<Output, String> {
        let info = self.inspect(input, cancel).await?;
        if info.hdr {
            return Err(
                "此视频是 HDR。当前仅处理 SDR，请先导出 SDR 版本，以避免亮度或颜色失真。".into(),
            );
        }
        let custom = !settings.custom_args.trim().is_empty();
        if !custom && settings.codec == "av1" && info.width.min(info.height) < 64 {
            return Err("AV1 不支持此视频的小尺寸，请把编码切换为 H.264 后重试。".into());
        }
        settings.validate()?;
        std::fs::create_dir_all(directory).map_err(|e| e.to_string())?;
        std::fs::create_dir_all(logs).map_err(|e| e.to_string())?;
        let extension = settings.output_extension();
        let temp = TempFile(directory.join(format!(".picsharp-video-{id}.{extension}")));
        let log = logs.join(format!("{id}.log"));
        let args = encode_args_with_settings(input, &temp.0, &info, settings);
        let mut err = std::fs::File::create(&log).map_err(|e| e.to_string())?;
        use std::io::Write;
        writeln!(
            err,
            "{}",
            serde_json::json!({"executable": self.ffmpeg, "arguments": args})
        )
        .map_err(|e| e.to_string())?;
        check_cancel(cancel)?;
        let start = std::time::Instant::now();
        let mut child = command(&self.ffmpeg)
            .args(&args)
            .stdout(Stdio::piped())
            .stderr(Stdio::from(err))
            .spawn()
            .map_err(|e| format!("无法启动 FFmpeg：{e}"))?;
        let stdout = child.stdout.take().ok_or("无法读取编码进度。")?;
        let mut lines = BufReader::new(stdout).lines();
        let mut state = Progress::default();
        loop {
            tokio::select! {
                _ = cancelled(cancel) => { let _ = child.kill().await; return Err(CANCELLED.into()); }
                line = lines.next_line() => match line {
                    Ok(Some(line)) => if state.parse(&line, info.duration) { progress(state.clone()); },
                    Ok(None) => break,
                    Err(e) => { let _ = child.kill().await; return Err(e.to_string()); }
                }
            }
        }
        let status = tokio::select! {
            _ = cancelled(cancel) => { let _ = child.kill().await; return Err(CANCELLED.into()); }
            status = child.wait() => status.map_err(|e| e.to_string())?
        };
        check_cancel(cancel)?;
        if !status.success() {
            return Err(format!(
                "压缩失败（{status}），请检查磁盘空间、权限或更换预设。日志：{}",
                log.display()
            ));
        }
        let output_info = self.inspect(&temp.0, cancel).await?;
        let bytes = std::fs::metadata(&temp.0).map_err(|e| e.to_string())?.len();
        // Muting audio intentionally drops every audio stream; custom
        // commands may trim or drop streams, so only sanity-check size.
        let expected_audio_streams = if settings.audio == "mute" {
            0
        } else {
            info.audio.len()
        };
        if bytes == 0
            || (!custom
                && ((output_info.duration - info.duration).abs()
                    >= 1.0_f64.max(info.duration * 0.01)
                    || output_info.audio.len() != expected_audio_streams))
        {
            return Err("输出完整性检查未通过，未保存成品；原视频未改动。".into());
        }
        check_cancel(cancel)?;
        let source_name = input.file_stem().and_then(|name| name.to_str()).unwrap_or("video");
        let spec_name = format!("{source_name}_{}x{}", output_info.width, output_info.height);
        let path = publish(&temp.0, directory, &spec_name, extension)?;
        // Removing the staging hard link changes ctime; stamp only the final version.
        drop(temp);
        let stamp = Some(super::retention::stamp(&path)?);
        Ok(Output {
            path,
            bytes,
            elapsed: start.elapsed().as_secs_f64(),
            log,
            stamp,
            protection_checked: true,
        })
    }
}

pub fn publish(temp: &Path, directory: &Path, stem: &str, extension: &str) -> Result<PathBuf, String> {
    for index in 0..10000 {
        let suffix = if index == 0 {
            String::new()
        } else {
            format!("_{}", index + 1)
        };
        let path = directory.join(format!("{stem}{suffix}.{extension}"));
        match std::fs::hard_link(temp, &path) {
            Ok(()) => return Ok(path),
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => continue,
            Err(e) => {
                return Err(format!(
                    "无法安全保存成品：{e}。请选择支持硬链接的本机输出文件夹。"
                ))
            }
        }
    }
    Err("同名输出过多，请更换输出文件夹。".into())
}
