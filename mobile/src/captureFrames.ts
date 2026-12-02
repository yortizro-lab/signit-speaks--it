import type { CameraView } from 'expo-camera';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

const FRAMES = 3;
const GAP_MS = 250;
const WIDTH = 512;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// A few downscaled frames per request give the model motion context while keeping uploads small.
export async function captureFrames(camera: CameraView, isCancelled: () => boolean): Promise<string[]> {
  const frames: string[] = [];
  for (let i = 0; i < FRAMES && !isCancelled(); i++) {
    const photo = await camera.takePictureAsync({ quality: 0.5, shutterSound: false });
    const image = await ImageManipulator.manipulate(photo.uri).resize({ width: WIDTH }).renderAsync();
    const out = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.6, base64: true });
    if (out.base64) frames.push(out.base64);
    if (i < FRAMES - 1) await sleep(GAP_MS);
  }
  return frames;
}
