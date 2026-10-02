import axios from "../AxiosConfig.jsx"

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
        </>
    )
};

export default TestPage