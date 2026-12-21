import { create } from 'zustand';
import EventEmitter from 'eventemitter3';
import useAppStore from './app';
import { ICompressor } from '@/utils/compressor';
import { clearImageViewerCache } from '@/components/image-viewer/cache';
import { trimWatchHistory } from '@/utils/watch-history';
import type { ImageExportSpec } from '@/utils/image-exports';

interface CompressionState {
  working: boolean;
  inCompressing: boolean;
  watchingFolder: string;
  eventEmitter: EventEmitter;
  files: FileInfo[];
  fileMap: Map<string, FileInfo>;
  selectedFiles: string[];
  imageExportSpecs: ImageExportSpec[];
}

interface CompressionAction {
  setWorking: (value: boolean) => void;
  setInCompressing: (inCompressing: boolean) => void;
  setWatchingFolder: (path: string) => void;
  setFiles: (files: FileInfo[]) => void;
  appendFiles: (files: FileInfo[]) => void;
  setSelectedFiles: (paths: string[]) => void;
  setImageExportSpecs: (specs: ImageExportSpec[]) => void;
  removeFile: (path: string) => void;
  restartCompression: () => void;
  reset: () => void;
  trimWatchHistory: () => void;
}

const useCompressionStore = create<CompressionState & CompressionAction>((set, get) => ({
  working: false,
  eventEmitter: new EventEmitter(),
  watchingFolder: '',
  files: [],
  fileMap: new Map(),
  selectedFiles: [],
  imageExportSpecs: [],
  inCompressing: false,
  setWorking: (value: boolean) => {
    set({ working: value });
  },
  setInCompressing: (inCompressing: boolean) => {
    set({ inCompressing });
  },
  setWatchingFolder: (path) => {
    set({ watchingFolder: path });
  },
  setFiles: (files: FileInfo[]) => {
    if (get().watchingFolder) files = trimWatchHistory(files);
    set({
      files,
      fileMap: new Map(files.map((file) => [file.path, file])),
      selectedFiles: files.map((file) => file.path),
    });
  },
  appendFiles: (incoming) => {
    const { files, selectedFiles, fileMap } = get();
    const nextMap = new Map(fileMap);
    const additions = incoming.filter((file) => {
      if (nextMap.has(file.path)) return false;
      nextMap.set(file.path, file);
      return true;
    });
    if (additions.length) {
      set({
        files: [...files, ...additions],
        fileMap: nextMap,
        selectedFiles: [...selectedFiles, ...additions.map((file) => file.path)],
        working: true,
      });
    }
  },
  setSelectedFiles: (paths) => set({ selectedFiles: paths }),
  setImageExportSpecs: (specs) => set({ imageExportSpecs: specs }),
  trimWatchHistory: () => {
    if (!get().watchingFolder) return;
    const files = trimWatchHistory(get().files);
    if (files !== get().files) {
      const fileMap = new Map(files.map((file) => [file.path, file]));
      set({
        files,
        fileMap,
        selectedFiles: get().selectedFiles.filter((path) => fileMap.has(path)),
      });
    }
  },
  removeFile: (path: string) => {
    const targetIndex = get().files.findIndex((file) => file.path === path);
    if (targetIndex !== -1) {
      get().files.splice(targetIndex, 1);
      get().fileMap.delete(path);
      const selectedFiles = get().selectedFiles.filter((file) => file !== path);
      set({
        files: [...get().files],
        fileMap: new Map(get().fileMap),
        selectedFiles,
      });
    }
  },
  restartCompression: () => {
    clearImageViewerCache();
    useAppStore.getState().clearImageCache();
    const files = get().files.map((file) => ({
      ...file,
      status: ICompressor.Status.Pending,
      compressedBytesSize: 0,
      formattedCompressedBytesSize: '',
      compressedDiskSize: 0,
      formattedCompressedDiskSize: '',
      compressRate: '',
      outputPath: '',
      originalTempPath: '',
      originalTempPathConverted: '',
      errorMessage: undefined,
      convertResults: undefined,
      ssim: 0,
      videoPhase: undefined,
      videoProgress: undefined,
    }));
    set({
      files,
      fileMap: new Map(files.map((file) => [file.path, file])),
      selectedFiles: files.map((file) => file.path),
    });
  },
  reset: () => {
    clearImageViewerCache();
    useAppStore.getState().clearImageCache();
    set({
      working: false,
      inCompressing: false,
      watchingFolder: '',
      files: [],
      fileMap: new Map(),
      selectedFiles: [],
      imageExportSpecs: [],
    });
  },
}));

export default useCompressionStore;
