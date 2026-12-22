export type TestResult = {
  /** Of microphone input when it was asked, to find it again in the saved recording. */
  askedAt: number;
  asked: string;
  heard: string;
  isGood: boolean;
  levelDb: number | null;
  seconds: number | null;
  tries: number;
};
