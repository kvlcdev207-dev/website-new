"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { signOut } from "next-auth/react";
import { AnimatePresence, motion } from "framer-motion";
import type { Session } from "next-auth";

const EASE = [0.22, 1, 0.36, 1] as const;

const initialsOf = (name: string) =>
  name
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase() || "?";

// The user's Google photo, or their initials if there is no photo
export function Avatar({
  name,
  image,
  className = "h-9 w-9 text-sm",
}: {
  name: string;
  image?: string | null;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (image && !failed) {
    return (
      // A plain <img> is fine here: it is a small Google profile photo
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={image}
        alt=""
        // Google photos sometimes refuse to load when a referrer is sent
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${className} rounded-full object-cover ring-2 ring-white`}
      />
    );
  }
  return (
    <span
      className={`${className} inline-flex items-center justify-center rounded-full bg-leo-blue font-bold text-white ring-2 ring-white`}
    >
      {initialsOf(name)}
    </span>
  );
}

type User = Session["user"];

const isAdmin = (user: User) => user.role === "admin" || user.role === "superadmin";

// Desktop: photo button that opens a small menu
export function UserMenu({ user }: { user: User }) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const name = user.name || "Member";

  // Close when clicking outside the menu or pressing Escape
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (!wrapperRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const itemClass =
    "flex w-full items-center rounded-lg px-3 py-2 text-left text-sm font-medium text-leo-gray transition-colors hover:bg-leo-blue/5 hover:text-leo-blue focus:outline-none focus-visible:bg-leo-blue/5";

  return (
    <div ref={wrapperRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Open account menu"
        className="flex items-center rounded-full shadow-sm ring-1 ring-leo-gray/15 transition-shadow hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-leo-blue/50"
      >
        <Avatar name={name} image={user.image} />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ duration: 0.18, ease: EASE }}
            className="absolute right-0 mt-2 w-64 origin-top-right rounded-xl border border-leo-gray/10 bg-white p-2 shadow-xl shadow-leo-gray/10"
          >
            <div className="flex items-center gap-3 border-b border-leo-gray/10 px-3 pb-3 pt-1">
              <Avatar name={name} image={user.image} className="h-10 w-10 text-sm" />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-leo-gray">{name}</p>
                {user.email && (
                  <p className="truncate text-xs text-leo-gray/70">{user.email}</p>
                )}
              </div>
            </div>
            <div className="pt-2">
              <Link href="/submit" role="menuitem" className={itemClass} onClick={() => setOpen(false)}>
                Write
              </Link>
              {isAdmin(user) && (
                <Link href="/admin" role="menuitem" className={itemClass} onClick={() => setOpen(false)}>
                  Admin dashboard
                </Link>
              )}
              <button
                type="button"
                role="menuitem"
                onClick={() => signOut({ callbackUrl: "/" })}
                className={`${itemClass} text-red-600 hover:bg-red-50 hover:text-red-700`}
              >
                Sign out
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// Mobile: shown inside the ☰ menu
export function MobileUserSection({ user }: { user: User }) {
  const name = user.name || "Member";
  const linkClass =
    "flex items-center rounded-lg px-3 py-3 text-sm font-medium text-leo-gray transition-colors hover:bg-leo-blue/5 hover:text-leo-blue";

  return (
    <div className="border-t border-leo-gray/10 pt-3">
      <div className="flex items-center gap-3 px-3 pb-2">
        <Avatar name={name} image={user.image} className="h-10 w-10 text-sm" />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-leo-gray">{name}</p>
          {user.email && <p className="truncate text-xs text-leo-gray/70">{user.email}</p>}
        </div>
      </div>
      <Link href="/submit" className={linkClass}>
        Write
      </Link>
      {isAdmin(user) && (
        <Link href="/admin" className={linkClass}>
          Admin dashboard
        </Link>
      )}
      <button
        type="button"
        onClick={() => signOut({ callbackUrl: "/" })}
        className="mt-1 flex w-full items-center justify-center rounded-lg border border-red-200 px-5 py-3 text-sm font-semibold text-red-600 transition-colors hover:bg-red-50"
      >
        Sign out
      </button>
    </div>
  );
}
