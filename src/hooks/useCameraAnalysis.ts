import { useCallback, useEffect, useRef, useState } from 'react';
import {
  FaceLandmarker,
  FilesetResolver,
  PoseLandmarker,
  type FaceLandmarkerResult,
  type PoseLandmarkerResult,
} from '@mediapipe/tasks-vision';
import { applyPoseSignals, emptySignals, extractFaceSignals, type FrameSignals } from '@/services/bodylang/signals';

const WASM_BASE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0/wasm';
const FACE_MODEL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const POSE_MODEL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task';

const SAMPLE_INTERVAL_MS = 140; // ~7 fps

export type CameraPhase = 'off' | 'loading' | 'running' | 'error';

export interface UseCameraAnalysisResult {
  phase: CameraPhase;
  error: string;
  /** latest eye-contact estimate, 0..100, for the live gauge */
  liveEyeContact: number;
  /** true while the camera feed is being analyzed */
  analyzing: boolean;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  start: () => Promise<void>;
  stop: () => void;
  /** collected signals; call before stop() to retain data */
  collect: () => FrameSignals[];
}

/**
 * Runs MediaPipe Face + Pose landmarkers on a sampled camera stream.
 * All processing is local; frames never leave the device.
 */
export function useCameraAnalysis(): UseCameraAnalysisResult {
  const [phase, setPhase] = useState<CameraPhase>('off');
  const [error, setError] = useState('');
  const [liveEyeContact, setLiveEyeContact] = useState(0);
  const [analyzing, setAnalyzing] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const faceRef = useRef<FaceLandmarker | null>(null);
  const poseRef = useRef<PoseLandmarker | null>(null);
  const timerRef = useRef<number | null>(null);
  const signalsRef = useRef<FrameSignals[]>([]);
  const prevSignalsRef = useRef<FrameSignals | null>(null);
  const runningRef = useRef(false);

  const stop = useCallback(() => {
    runningRef.current = false;
    setAnalyzing(false);
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    faceRef.current?.close();
    faceRef.current = null;
    poseRef.current?.close();
    poseRef.current = null;
    setPhase('off');
    setLiveEyeContact(0);
  }, []);

  const sample = useCallback(() => {
    const video = videoRef.current;
    if (!video || video.readyState < 2) return;
    const now = performance.now();

    let faceSignals: FrameSignals | null = null;
    try {
      const faceResult: FaceLandmarkerResult = faceRef.current!.detectForVideo(video, now);
      faceSignals = extractFaceSignals(faceResult, prevSignalsRef.current ?? undefined);
    } catch {
      faceSignals = null; // model not ready for this frame
    }

    let signals = faceSignals ?? { ...emptySignals(), faceFound: false, poseFound: false };
    try {
      const poseResult: PoseLandmarkerResult = poseRef.current!.detectForVideo(video, now);
      signals = applyPoseSignals(poseResult, signals) ?? signals;
    } catch {
      // face-only frames are still useful
    }

    prevSignalsRef.current = signals;
    signalsRef.current.push(signals);
    setLiveEyeContact(Math.round(signals.eyeContact * 100));
  }, []);

  const start = useCallback(async () => {
    if (runningRef.current) return;
    setError('');
    setPhase('loading');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
        audio: false,
      });
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }

      const { FaceLandmarker: F, PoseLandmarker: P, FilesetResolver: FR } = await import(
        '@mediapipe/tasks-vision'
      );
      const fileset = await FR.forVisionTasks(WASM_BASE);
      faceRef.current = await F.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: FACE_MODEL, delegate: 'GPU' },
        runningMode: 'VIDEO',
        numFaces: 1,
        outputFaceBlendshapes: true,
        outputFacialTransformationMatrixes: false,
      });
      poseRef.current = await P.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: POSE_MODEL, delegate: 'GPU' },
        runningMode: 'VIDEO',
        numPoses: 1,
      });

      signalsRef.current = [];
      prevSignalsRef.current = null;
      runningRef.current = true;
      setPhase('running');
      setAnalyzing(true);
      timerRef.current = window.setInterval(sample, SAMPLE_INTERVAL_MS);
    } catch (err) {
      const name = (err as { name?: string })?.name;
      setError(
        name === 'NotAllowedError'
          ? 'Camera access was denied. You can continue the interview without camera analysis.'
          : 'Could not start the camera. You can continue without camera analysis.',
      );
      stop();
      setPhase('error');
    }
  }, [sample, stop]);

  const collect = useCallback(() => {
    const out = signalsRef.current;
    signalsRef.current = [];
    return out;
  }, []);

  useEffect(() => stop, [stop]);

  return { phase, error, liveEyeContact, analyzing, videoRef, start, stop, collect };
}
