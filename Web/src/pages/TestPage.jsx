import axios from "../AxiosConfig.jsx"
import { getVideo, getVideosByChannel } from "../api/videos.js"
import { useNotification } from "../hooks/useNotification";
import { getHealth } from "../api/health";
import axios from "../AxiosConfig.jsx"
import { getVideo } from "../api/videos.js"

// Page for testing features

function TestPage() { 
    const { notify } = useNotification();
    return (
        <>
            <nav className="TestPage">
            </nav>
            <div className="TestPage-content">
                <h1>Test Page</h1>
                <p>This is a simple test page for verifying functionality.</p>
            </div>
            <button onClick={async () => {
                const data = await getHealth();
                notify(`API Health: ${data.status}`, "info", 2000);
                console.log(data);
            }}>
                API Health Call
            </button>
            <input type="text" placeholder="Enter Video ID" id="videoIdInput" />
            <button onClick={async () => {
                try {
                    const videoData = await getVideo(document.getElementById('videoIdInput').value);
                    console.log(videoData);
                    notify(`Video Data: ${JSON.stringify(videoData)}`, "info", null);
                } catch (error) {
                    console.error(error);
                }
            }}>
                Get Video
            </button>

            <input type="text" placeholder="Enter Video Channel ID" id="videoChannelIdInput" />
            <button onClick={async () => {
                try {
                    const videoData = await getVideosByChannel(document.getElementById('videoChannelIdInput').value);
                    console.log(videoData);
                    notify(`Video Data: ${JSON.stringify(videoData)}`, "info", null);
                } catch (error) {
                    console.error(error);
                }
            }}>
                Get Videos by Channel
            </button>
            <button onClick={async () => {
                try {
                    notify("This is a test notification!", "info", 1000);
                    notify("This is a success notification!", "success", 1500);
                    notify("This is a warning notification!", "warning", 2000);
                    notify("This is an error notification!", "error", 2500);
                } catch (error) {
                    console.error(error);
                }
            }}>
                Send Alerts
            </button>
        </>
    )
};

export default TestPage