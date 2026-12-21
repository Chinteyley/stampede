/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as browsers from "../browsers.js";
import type * as crowd from "../crowd.js";
import type * as http from "../http.js";
import type * as imessage from "../imessage.js";
import type * as interviews from "../interviews.js";
import type * as llm from "../llm.js";
import type * as mapper from "../mapper.js";
import type * as memory from "../memory.js";
import type * as personas from "../personas.js";
import type * as photon from "../photon.js";
import type * as runs from "../runs.js";
import type * as verdict from "../verdict.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  browsers: typeof browsers;
  crowd: typeof crowd;
  http: typeof http;
  imessage: typeof imessage;
  interviews: typeof interviews;
  llm: typeof llm;
  mapper: typeof mapper;
  memory: typeof memory;
  personas: typeof personas;
  photon: typeof photon;
  runs: typeof runs;
  verdict: typeof verdict;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  photon: import("@photon-ai/convex/_generated/component.js").ComponentApi<"photon">;
};
