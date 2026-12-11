(function (root, factory) {
    const api = factory();
    if (typeof module === "object" && module.exports) {
        module.exports = api;
    } else {
        root.BazarGhorProductVideo = api;
    }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
    "use strict";

    const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
    const VIMEO_ID = /^[0-9]{5,15}$/;

    function parseVideoUrl(value) {
        let url;
        try {
            url = new URL(String(value ?? ""));
        } catch {
            return null;
        }

        if (url.protocol !== "https:" || url.username || url.password) return null;
        const host = url.hostname.toLowerCase().replace(/^www\./, "");

        if (host === "youtu.be") {
            const id = url.pathname.split("/").filter(Boolean)[0] || "";
            return YOUTUBE_ID.test(id) ? { provider: "youtube", id } : null;
        }

        if (host === "youtube.com" || host === "m.youtube.com") {
            const parts = url.pathname.split("/").filter(Boolean);
            let id = "";
            if (url.pathname === "/watch") id = url.searchParams.get("v") || "";
            else if (["embed", "shorts", "live"].includes(parts[0])) id = parts[1] || "";
            return YOUTUBE_ID.test(id) ? { provider: "youtube", id } : null;
        }

        if (host === "vimeo.com" || host === "player.vimeo.com") {
            const parts = url.pathname.split("/").filter(Boolean);
            const id = host === "player.vimeo.com"
                ? (parts[0] === "video" ? parts[1] || "" : "")
                : (parts[0] || "");
            return VIMEO_ID.test(id) ? { provider: "vimeo", id } : null;
        }

        return null;
    }

    function getEmbedUrl(provider, id) {
        const safeId = String(id ?? "");
        if (provider === "youtube" && YOUTUBE_ID.test(safeId)) {
            return "https://www.youtube-nocookie.com/embed/" + safeId;
        }
        if (provider === "vimeo" && VIMEO_ID.test(safeId)) {
            return "https://player.vimeo.com/video/" + safeId;
        }
        return "";
    }

    function getProductVideos(links, limit = 3) {
        if (!Array.isArray(links)) return [];
        const safeLimit = Number.isSafeInteger(limit) ? Math.max(0, Math.min(3, limit)) : 3;
        const seen = new Set();
        const videos = [];

        for (const link of links) {
            const parsed = parseVideoUrl(link?.url);
            if (!parsed) continue;
            const key = parsed.provider + ":" + parsed.id;
            if (seen.has(key)) continue;
            seen.add(key);
            videos.push({
                provider: parsed.provider,
                id: parsed.id,
                title: String(link?.title || "Product video").slice(0, 120),
                embedUrl: getEmbedUrl(parsed.provider, parsed.id)
            });
            if (videos.length >= safeLimit) break;
        }

        return videos;
    }

    return Object.freeze({ parseVideoUrl, getEmbedUrl, getProductVideos });
});
