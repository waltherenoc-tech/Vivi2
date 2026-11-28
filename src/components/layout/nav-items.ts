import { ArrowDownToLine, Clock, Crown, Compass, History, Home, Library, ThumbsUp, Users, Zap, type LucideIcon } from "lucide-react";

export interface NavItem { href: string; label: string; icon: LucideIcon }

export const PRIMARY_NAV: NavItem[] = [
  { href: "/", label: "Home", icon: Home },
  { href: "/explore", label: "Explore", icon: Compass },
  { href: "/shorts", label: "Shorts", icon: Zap },
  { href: "/subscriptions", label: "Subscriptions", icon: Users },
];

export const LIBRARY_NAV: NavItem[] = [
  { href: "/library", label: "My Library", icon: Library },
  { href: "/history", label: "History", icon: History },
  { href: "/watch-later", label: "Watch Later", icon: Clock },
  { href: "/liked", label: "Liked Videos", icon: ThumbsUp },
  { href: "/downloads", label: "Downloads", icon: ArrowDownToLine },
  { href: "/premium", label: "Vivi2 Premium", icon: Crown },
];

export const isActive = (pathname: string, href: string) =>
  href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
