import "server-only";
import { cache } from "react";
import { backendQuery } from "./client";
export const getCurrentSessionUser = cache(() => backendQuery("session"));
