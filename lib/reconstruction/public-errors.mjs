// Stable user-facing errors. Never send browser logs, filesystem paths,
// source URL queries, stack traces, raw response bodies or provider details.
const known=new Set([
  "Only standard-port public HTTP(S) URLs are permitted.",
  "Private or special-use addresses are not allowed.",
  "Use a public URL without a query string or fragment.",
  "The source does not resolve exclusively to public IPv4 addresses.",
  "Source DNS lookup timed out.",
  "Source network budget exhausted.",
  "Source response was interrupted.",
  "Too many redirects.",
  "Invalid source redirect.",
  "Source did not return accessible HTML.",
  "Source resource exceeds size limit.",
  "Source read timed out.",
  "Source timed out."
]);
const generated=new Set([
  "Enter a valid public HTTP(S) URL.",
  "The source hostname could not be resolved. Check the URL or try again later.",
  "Local Chromium could not start. Run npm run check:setup for installation guidance.",
  "The source could not be observed. Check the public URL, network and local setup. Run npm run check:setup to diagnose the local browser."
]);
export function isPublicCaptureMessage(message){return known.has(message)||generated.has(message);}
export function publicCaptureError(error){
  const message=error instanceof Error?error.message:"";
  if(known.has(message))return message;
  if(error?.code==="ERR_INVALID_URL")return "Enter a valid public HTTP(S) URL.";
  if(["ENOTFOUND","EAI_AGAIN","EAI_FAIL"].includes(error?.code))return "The source hostname could not be resolved. Check the URL or try again later.";
  if(/^browserType\.launch:/.test(message))return "Local Chromium could not start. Run npm run check:setup for installation guidance.";
  return "The source could not be observed. Check the public URL, network and local setup. Run npm run check:setup to diagnose the local browser.";
}
