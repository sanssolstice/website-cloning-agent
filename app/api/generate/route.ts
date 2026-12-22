import { NextResponse } from "next/server";

// Legacy routes permitted unsafe network/file/code execution. Retired in this branch.
export async function POST() {
  return NextResponse.json({error:"Legacy endpoint retired. Use /api/reconstruct."},{status:410});
}
