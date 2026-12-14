import type { ApiContext } from "./context.js";
import {
  captureSecurePortalElement,
  resolveSecurePortalContext,
} from "./secure-portal.js";

export async function getStudentCardScreenshot(ctx: ApiContext): Promise<{
  base64: string;
  path: string;
  studentNo: string;
  secureHost: string;
  callbackUrl: string;
  finalUrl: string;
  elementSize?: { width: number; height: number };
}> {
  const { studentNo, secureHost, callbackUrl, cookies } =
    await resolveSecurePortalContext(ctx, "/mypage/student_card/index");
  const screenshotResult = await captureSecurePortalElement({
    startUrl: callbackUrl,
    waitForSelector: "#main",
    screenshotName: `student-card-${Date.now()}.png`,
    cookies,
  });
  return { ...screenshotResult, studentNo, secureHost, callbackUrl };
}
