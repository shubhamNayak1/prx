"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { auth } from "@/lib/auth";

export default function Index() {
  const router = useRouter();
  useEffect(() => {
    router.replace(auth.isAuthed() ? "/home" : "/login");
  }, [router]);
  return null;
}
