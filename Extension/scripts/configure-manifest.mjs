import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnv } from "vite";

const extensionRoot = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    ".."
);
const env = loadEnv("production", extensionRoot, "VITE_");
const apiBaseUrl =
    process.env.VITE_API_URL || env.VITE_API_URL || "http://localhost:8000";

let apiOrigin;
try {
    const apiUrl = new URL(apiBaseUrl);
    if (!new Set(["http:", "https:"]).has(apiUrl.protocol)) {
        throw new Error("must use http or https");
    }
    apiOrigin = apiUrl.origin;
} catch (error) {
    throw new Error(
        `Invalid VITE_API_URL "${apiBaseUrl}": ${error.message}`
    );
}

const manifestPath = path.join(extensionRoot, "dist", "manifest.json");
const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
const apiHostPermission = `${apiOrigin}/*`;
manifest.host_permissions = [
    ...new Set([...(manifest.host_permissions || []), apiHostPermission])
];

await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`Configured extension API host: ${apiOrigin}`);
