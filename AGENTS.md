# 项目验收

完成每轮代码修改后，重新打包 Windows x64 桌面安装包供用户测试。确认安装包来自本轮修改，并在交付时提供产物路径。若打包失败，先排查并重试可恢复的错误，再报告具体阻塞。

本机使用 `x86_64-pc-windows-gnu` 和 `C:\msys64\mingw64\bin`。图片服务有改动时，用 `scripts/build-windows-sidecar.mjs` 重新生成并验证 Sidecar。确认 `apps/picsharp-app/src-tauri/resources/video` 内有同架构的 FFmpeg 和 ffprobe。在仓库根执行 `pnpm --filter @picsharp/picsharp-app tauri build --target x86_64-pc-windows-gnu --bundles nsis --config src-tauri/tauri.windows.local.conf.json --ci`，产物位于 `target/x86_64-pc-windows-gnu/release/bundle/nsis`。
