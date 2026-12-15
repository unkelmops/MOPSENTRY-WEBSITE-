import { queryOptions } from "@tanstack/react-query";
import { apiRequest } from "./mopsentry-api";

export type TradingAccount = {
  platform: "mt4" | "mt5"; broker_server: string; login: string; connection_key: string;
  status: "pending" | "connected" | "disconnected"; last_heartbeat: string | null;
  balance: number | null; equity: number | null; account_currency: string | null;
  ea_state: string | null; ea_version: string | null; open_trade_count: number; pending_order_count: number;
  open_trades?: unknown[] | string; pending_orders?: unknown[] | string;
};
export type TradingAccountSnapshot = TradingAccount;

export const tradingAccountQuery = queryOptions({
  queryKey:["trading-account"],staleTime:5000,refetchInterval:5000,refetchIntervalInBackground:false,refetchOnWindowFocus:true,
  queryFn:async():Promise<TradingAccountSnapshot>=>{
    const result=await apiRequest<{account:TradingAccount}>("/api/account");
    if(!result.account) throw new Error("Trading account is not available yet.");
    const parseList = (value: unknown): unknown[] => {
      if (Array.isArray(value)) return value;
      if (typeof value === "string") {
        try { const parsed = JSON.parse(value); return Array.isArray(parsed) ? parsed : []; }
        catch { return []; }
      }
      return [];
    };
    return {
      ...result.account,
      open_trades: parseList(result.account.open_trades),
      pending_orders: parseList(result.account.pending_orders),
    };
  },
});
export async function saveTradingAccount(patch:Partial<Pick<TradingAccount,"platform"|"broker_server"|"login">>){
  await apiRequest("/api/account",{method:"PATCH",body:JSON.stringify(patch)});
}
function randomHex(byteLength:number){const bytes=new Uint8Array(byteLength);crypto.getRandomValues(bytes);return Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("").toUpperCase();}
export function generateConnectionKey(){return randomHex(10);}
export async function regenerateConnectionKey(){
  const result=await apiRequest<{connection_key:string}>("/api/account/rotate-key",{method:"POST"});
  if(!result.connection_key) throw new Error("The new connection key was not returned.");
  return result.connection_key;
}
