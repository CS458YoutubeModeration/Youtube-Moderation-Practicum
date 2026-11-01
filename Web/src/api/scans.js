import axios from "../AxiosConfig.jsx";

export async function startChannelScan(channelId, scans) {
    const response = await axios.post(
        `/channels/${encodeURIComponent(channelId)}/scan`,
        { scans }
    );

    return response.data;
}

export async function startAllChannelsScan(scans) {
    const response = await axios.post("/channels/scan", { scans });

    return response.data;
}

export async function getScanStatus(scanId) {
    const response = await axios.get(
        `/scans/${encodeURIComponent(scanId)}`
    );

    return response.data;
}