import { createClient } from "@/lib/supabase/client";

/** fullness: 0 (đói lả) đến 100 (no). Tính theo giờ máy chủ. */
async function call(fn: "fish_get" | "fish_feed"): Promise<number> {
  const { data, error } = await createClient().rpc(fn);
  if (error) throw error;
  return Number(data);
}

/** Lấy cá của mình; lần đầu sẽ được cấp 1 con. */
export const getMyFish = () => call("fish_get");
export const feedMyFish = () => call("fish_feed");
