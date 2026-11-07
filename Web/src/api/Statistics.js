export async function getStatistics() {
    const response = await axios.get("/statistics");
    return response.data;
}