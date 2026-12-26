import { panel } from "./src/panel";
import { resolveAdmin } from "./src/admin";
import { init } from "./src/db";
import { initBetterAuth } from "./src/better-auth";
import { errorResponse, sha256 } from "./src/util";
import { handleApi } from "./src/index";
import { publicJournalPage } from "./src/public-journals";
import type { Env } from "./src/types";
type Bindings = Env & { ASSETS: { fetch(r: Request): Promise<Response> } };
export default {
  async fetch(
    request: Request,
    env: Bindings,
    ctx: { waitUntil(p: Promise<unknown>): void }
  ) {
    const url = new URL(request.url);
    if (url.hostname === "super.lucilio.it" && url.pathname === "/" &&
        (request.method === "GET" || request.method === "HEAD")) {
      url.pathname = "/hq";
      url.searchParams.set("app", "1");
      return new Response(null, {status: 302, headers: {
        Location: url.href, "Cache-Control": "no-store"
      }});
    }
    if (url.pathname.startsWith("/p/")) {
      if (request.method !== "GET" && request.method !== "HEAD")
        return new Response("Method not allowed", { status: 405 });
      try {
        await init(env.DB);
        return await publicJournalPage(env.DB!, url.pathname.slice(3), request.method === "HEAD");
      } catch (e) { return errorResponse(e); }
    }
    if (!url.pathname.startsWith("/api/")) {
      if (/^\/hq\/?$/.test(url.pathname)) {
        if (env.FIRST_USER_ADMIN === "true" && url.searchParams.get("admin") === "1")
          return Response.redirect(new URL("/hq-first-access",url).href,302);
        url.pathname = url.searchParams.get("aggiorna") === "1"
          ? "/hq-refresh"
          : url.searchParams.get("registrati") === "1"
          ? "/hq-registration"
          : url.searchParams.get("recupera") === "1"
          ? "/user-recovery"
          : url.searchParams.get("app") === "1"
            ? "/hq-launch"
            : "/admin-panel";
        url.search = "";
        const asset = await env.ASSETS.fetch(new Request(url, request));
        const response = new Response(asset.body, asset);
        response.headers.set("Cache-Control", "no-store");
        return response;
      }
      return env.ASSETS.fetch(request);
    }
    const settings: Env = {
      DB: env.DB,
      FILES: env.FILES,
      ADMIN_EMAIL: env.ADMIN_EMAIL,
      FIRST_USER_ADMIN: env.FIRST_USER_ADMIN,
      ACTIVATION_FROM: env.ACTIVATION_FROM, ACTIVATION_TO: env.ACTIVATION_TO,
      PUBLIC_ORIGIN: env.PUBLIC_ORIGIN,
      ADMIN_TEMP_PASSWORD: env.ADMIN_TEMP_PASSWORD,
      HQ_SETUP_HASH: env.HQ_SETUP_HASH,
      MAIL_FROM: env.MAIL_FROM,
      RESEND_API_KEY: env.RESEND_API_KEY,
      RESEND_API_URL: env.RESEND_API_URL,
      REGISTRATION_OPEN: env.REGISTRATION_OPEN
    };
    const path = url.pathname;
    if (
      path === "/api/admin/login" ||
      path === "/api/admin/logout" ||
      path === "/api/admin/user-recovery" ||
      path === "/api/admin/backups" ||
      path.startsWith("/api/admin/invites") ||
      /^\/api\/admin\/backups\/[^/]+\/download$/.test(path) ||
      (path === "/api/admin/users" && !request.headers.has("Authorization"))
    ) {
      const headers = new Headers(request.headers);
      if (
        headers.get("X-HQ-Panel") !== "1" ||
        (request.method !== "GET" && headers.get("Origin") !== url.origin)
      )
        return Response.json({ error: "forbidden" }, { status: 403 });
      const cookie = "__Host-hqadmin";
      const token = headers
        .get("Cookie")
        ?.match(/(?:^|; *)__Host-hqadmin=([A-Za-z0-9+/=]+)/)?.[1];
      if (
        request.method === "POST" &&
        path === "/api/admin/login"
      ) {
        try {
          const secret = await init(env.DB);
          await initBetterAuth(env.DB!, secret);
          return await panel(
            env.DB!,
            await resolveAdmin(env.DB!, settings),
            secret,
            request
          );
        } catch (e) {
          return errorResponse(e);
        }
      }
      headers.delete("Authorization");
      if (token) headers.set("Authorization", "Panel " + token);
      if (path === "/api/admin/logout" && request.method === "POST") {
        url.pathname = "/api/auth/logout";
        await init(env.DB);
        if (token)
          await env
            .DB!.prepare(
              "UPDATE hq_panel SET session_hash=NULL WHERE session_hash=?"
            )
            .bind(await sha256(token))
            .run();
        return Response.json(
          { ok: true },
          {
            headers: {
              "Cache-Control": "no-store",
              "Set-Cookie":
                cookie +
                "=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0"
            }
          }
        );
      }
      return handleApi(new Request(request, { headers }), settings, (p) =>
        ctx.waitUntil(p)
      );
    }
    return handleApi(request, settings, (p) => ctx.waitUntil(p));
  }
};
