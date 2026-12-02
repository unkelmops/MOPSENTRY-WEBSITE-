import { queryOptions } from "@tanstack/react-query";
import { apiRequest } from "./mopsentry-api";
export const appAccessQuery=queryOptions({
  queryKey:["app-access"],
  queryFn:async():Promise<boolean>=>{
    const result=await apiRequest<{enabled:boolean}>("/api/access");
    return result.enabled===true;
  },
});
