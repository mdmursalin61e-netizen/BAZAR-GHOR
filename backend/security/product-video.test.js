"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const video = require("../../assets/product-video");

const YT_ID = "dQw4w9WgXcQ";

test("parses supported HTTPS YouTube URL formats", () => {
    for (const url of [
        "https://www.youtube.com/watch?v=" + YT_ID,
        "https://youtu.be/" + YT_ID,
        "https://youtube.com/shorts/" + YT_ID,
        "https://m.youtube.com/live/" + YT_ID
    ]) {
        assert.deepEqual(video.parseVideoUrl(url), { provider: "youtube", id: YT_ID });
    }
});

test("parses supported Vimeo video URLs", () => {
    assert.deepEqual(video.parseVideoUrl("https://vimeo.com/123456789"), {
        provider: "vimeo",
        id: "123456789"
    });
    assert.deepEqual(video.parseVideoUrl("https://player.vimeo.com/video/123456789"), {
        provider: "vimeo",
        id: "123456789"
    });
});

test("rejects insecure URLs, unapproved hosts, credentials and malformed IDs", () => {
    const invalid = [
        "http://youtu.be/" + YT_ID,
        "https://evil.example/watch?v=" + YT_ID,
        "https://youtube.com.evil.example/watch?v=" + YT_ID,
        "https://user:pass@youtube.com/watch?v=" + YT_ID,
        "javascript:alert(1)",
        "https://youtube.com/watch?v=bad",
        "https://vimeo.com/not-a-number"
    ];
    for (const url of invalid) assert.equal(video.parseVideoUrl(url), null);
});

test("embed URLs are reconstructed from provider and validated IDs only", () => {
    assert.equal(video.getEmbedUrl("youtube", YT_ID), "https://www.youtube-nocookie.com/embed/" + YT_ID);
    assert.equal(video.getEmbedUrl("vimeo", "123456789"), "https://player.vimeo.com/video/123456789");
    assert.equal(video.getEmbedUrl("youtube", "https://evil.example"), "");
    assert.equal(video.getEmbedUrl("other", YT_ID), "");
});

test("product video selection deduplicates entries and enforces a maximum of three", () => {
    const links = [
        { url: "https://youtu.be/" + YT_ID, title: "First video" },
        { url: "https://youtube.com/watch?v=" + YT_ID, title: "Duplicate" },
        { url: "https://vimeo.com/123456789", title: "Second video" },
        { url: "https://youtu.be/abcdefghijk", title: "Third video" },
        { url: "https://youtu.be/lmnopqrstuv", title: "Fourth video" }
    ];
    const videos = video.getProductVideos(links, 3);
    assert.deepEqual(videos.map(item => item.id), [YT_ID, "123456789", "abcdefghijk"]);
    assert.equal(videos[0].title, "First video");
    assert.equal(video.getProductVideos(links, 99).length, 3);
});
