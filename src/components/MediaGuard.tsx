"use client";

import { useEffect } from "react";
import { probeMedia, watchMediaErrors } from "@/lib/media";

/** بيتأكد إن دومين الصوتيات والمقتطفات واصل، وإلا بيقلب على الرابط الاحتياطي (lib/media) */
export function MediaGuard() {
  useEffect(() => {
    probeMedia();
    return watchMediaErrors();
  }, []);
  return null;
}
