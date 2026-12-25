export function isTest(context) {
  return /\.(?:test|spec)\.[cm]?[jt]sx?$/u.test(context.filename);
}
