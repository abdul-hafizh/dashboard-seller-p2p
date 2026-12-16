"use client";

import useSWR from "swr";
import { apiFetch } from "@/lib/api-client";

const ENDPOINT = "system-settings/edit-service-rules";

/**
 * The admin's jasa edit prices (Aturan Jasa Edit, rupiah before PPN): for one
 * prompt design and one ready-to-print file. 0 = not set yet. Sellers only see
 * them — the server applies them itself.
 */
export function useEditServiceFees() {
  const { data } = useSWR([ENDPOINT, "fees"], () => apiFetch<{ PromptFee?: number; PrintFileFee?: number }>(ENDPOINT));
  const rules = data?.data;
  return { loaded: !!rules, prompt: rules?.PromptFee ?? 0, printFile: rules?.PrintFileFee ?? 0 };
}
