"use client";

import { use, useEffect } from "react";
import { useRouter } from "next/navigation";

export default function ShortTokenRedirectPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = use(params);
  const router = useRouter();

  useEffect(() => {
    router.replace(`/transfers?token=${encodeURIComponent(token)}`);
  }, [router, token]);

  return (
    <div className="flex min-h-screen items-center justify-center text-sm text-neutral-600">
      Redirecting to batch transfer...
    </div>
  );
}
