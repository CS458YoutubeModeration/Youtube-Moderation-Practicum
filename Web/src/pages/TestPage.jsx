3import axios from "../AxiosConfig.jsx"
import { getVideo } from "../api/videos.js"

// Page for testing features

function TestPage() { 
    return (
        <>
            <nav className="TestPage">
            </nav>
            <div className="TestPage-content">
                <h1>Test Page</h1>
                <p>This is a simple test page for verifying functionality.</p>
            </div>
            <button onClick={() => {
                axios.get('/health')
                    .then(response => {
                        console.log(response.data);
                    })
                    .catch(error => {
                        console.error(error);
                    });
            }}>
                API Health Call
            </button>
            <input type="text" placeholder="Enter Video ID" id="videoIdInput" />
            <button onClick={async () => {
                try {
                    const videoData = await getVideo(document.getElementById('videoIdInput').value);
                    console.log(videoData);
                } catch (error) {
                    console.error(error);
                }
            }}>
                Get Video
            </button>
        </>
    )
};

export default TestPage