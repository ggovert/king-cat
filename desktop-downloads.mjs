export function desktopPlatform({ userAgentData, userAgent = "", platform = "", maxTouchPoints = 0 }) {
  if (userAgentData?.mobile || /Android|CrOS/.test(userAgent)) return;
  const name = userAgentData?.platform || platform;
  if (/^win/i.test(name)) return "windows";
  if (/^mac/i.test(name) && !(name === "MacIntel" && maxTouchPoints > 1)) return "mac";
  if (/^linux(?!.*(?:arm|aarch64))/i.test(name)) return "linux";
}
