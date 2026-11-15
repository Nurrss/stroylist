"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "@/i18n/navigation";
import { homeFor, useMe } from "@/lib/hooks";
import type { Me, Role } from "@/lib/api/types";
import { Spinner } from "@/components/ui/States";

/** Client-side redirect only for UX — every rule is enforced by the API as well. */
export function Guard({ roles, needAccess = true, children }: {
  roles?: Role[]; needAccess?: boolean; children: (me: Me) => ReactNode;
}) {
  const { data: me, isLoading } = useMe();
  const router = useRouter();
  const pathname = usePathname();
  const roleOk = !!me && (!roles || roles.includes(me.role));
  const accessOk = !!me && (!needAccess || me.access_active);

  useEffect(() => {
    if (isLoading) return;
    if (!me) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    else if (!roleOk) router.replace(homeFor(me));
    else if (!accessOk) router.replace("/subscribe");
  }, [isLoading, me, roleOk, accessOk, router, pathname]);

  if (isLoading || !me || !roleOk || !accessOk) return <Spinner />;
  return <>{children(me)}</>;
}

/** For login/register pages: logged-in users go to their dashboard. */
export function GuestOnly({ children }: { children: ReactNode }) {
  const { data: me, isLoading } = useMe();
  const router = useRouter();
  useEffect(() => {
    if (!isLoading && me) router.replace(homeFor(me));
  }, [isLoading, me, router]);
  if (isLoading || me) return <Spinner />;
  return <>{children}</>;
}
