import React, { useState, useEffect } from 'react';
import axios from '../api/axios';

export default function TestPage() {
  // State for Channels
  const [channels, setChannels] = useState([]);
  const [channelInput, setChannelInput] = useState('');
  const [channelLoading, setChannelLoading] = useState(false);

  // State for Endpoint Tester / General Feedback
  const [endpointPath, setEndpointPath] = useState('/channels/');
  const [endpointMethod, setEndpointMethod] = useState('GET');
  const [requestBody, setRequestBody] = useState('');
  const [apiResponse, setApiResponse] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Fetch initial channels on load
  useEffect(() => {
    fetchChannels();
  }, []);

  const fetchChannels = async () => {
    try {
      const res = await axios.get('/channels/');
      setChannels(res.data);
    } catch (err) {
      console.error('Failed to load channels:', err);
    }
  };

  // Handle adding a channel using the exact backend schema { channel_input }
  const handleAddChannel = async (e) => {
    e.preventDefault();
    if (!channelInput.trim()) return;

    setChannelLoading(true);
    setError(null);

    try {
      await axios.post('/channels/', { channel_input: channelInput.trim() });
      setChannelInput('');
      await fetchChannels(); // Refresh list
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to add channel.');
    } finally {
      setChannelLoading(false);
    }
  };

  // Handle deleting a channel
  const handleDeleteChannel = async (channelId) => {
    try {
      await axios.delete(`/channels/${channelId}`);
      await fetchChannels();
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to delete channel.');
    }
  };

  // Flexible Endpoint Tester
  const handleTestRequest = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setApiResponse(null);

    try {
      let config = {
        method: endpointMethod,
        url: endpointPath,
      };

      if (['POST', 'PUT', 'PATCH'].includes(endpointMethod) && requestBody.trim()) {
        config.data = JSON.parse(requestBody);
      }

      const res = await axios(config);
      setApiResponse(res.data);
    } catch (err) {
      setError(err.response?.data?.detail || err.message);
      if (err.response?.data) {
        setApiResponse(err.response.data);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">API Test Bench</h1>
        <p className="text-muted-foreground mt-1">
          Manually test API interactions, sync workflows, and database routes.
        </p>
      </div>

      {/* Global Error Banner */}
      {error && (
        <div className="bg-destructive/15 text-destructive p-4 rounded-lg border border-destructive/35">
          <strong>Error:</strong> {error}
        </div>
      )}

      {/* Channel Synchronization Test Card */}
      <div className="p-5 border rounded-xl shadow-sm bg-card space-y-4">
        <h2 className="text-lg font-semibold">Channel Synchronization Test</h2>
        <form onSubmit={handleAddChannel} className="flex gap-2">
          <input
            type="text"
            placeholder="Channel ID, URL, or @handle"
            value={channelInput}
            onChange={(e) => setChannelInput(e.target.value)}
            className="flex-1 px-3 py-2 border rounded-md text-sm bg-background"
          />
          <button
            type="submit"
            disabled={channelLoading}
            className="bg-primary text-primary-foreground px-4 py-2 rounded-md text-sm font-medium hover:opacity-90 disabled:opacity-50"
          >
            {channelLoading ? 'Adding...' : 'Add Channel'}
          </button>
        </form>
        <div className="text-xs text-muted-foreground">
          Synced Channels in DB: <span className="font-semibold">{channels.length}</span>
        </div>
      </div>

      {/* Custom Endpoint Tester */}
      <div className="p-6 border rounded-xl shadow-sm bg-card space-y-4">
        <h2 className="text-lg font-semibold">Custom Endpoint Sandbox</h2>
        <form onSubmit={handleTestRequest} className="space-y-4">
          <div className="flex gap-4">
            <select
              value={endpointMethod}
              onChange={(e) => setEndpointMethod(e.target.value)}
              className="w-32 px-3 py-2 border rounded-md text-sm bg-background font-mono"
            >
              <option value="GET">GET</option>
              <option value="POST">POST</option>
              <option value="DELETE">DELETE</option>
              <option value="PUT">PUT</option>
            </select>
            <input
              type="text"
              value={endpointPath}
              onChange={(e) => setEndpointPath(e.target.value)}
              placeholder="/channels/, /videos/{id}, etc."
              className="flex-1 px-3 py-2 border rounded-md text-sm bg-background font-mono"
            />
            <button
              type="submit"
              disabled={loading}
              className="bg-secondary text-secondary-foreground px-6 py-2 rounded-md text-sm font-medium hover:opacity-90"
            >
              {loading ? 'Sending...' : 'Send Request'}
            </button>
          </div>

          {['POST', 'PUT', 'PATCH'].includes(endpointMethod) && (
            <div>
              <label className="block text-xs font-medium mb-1 text-muted-foreground">
                Request Body (JSON)
              </label>
              <textarea
                rows={3}
                value={requestBody}
                onChange={(e) => setRequestBody(e.target.value)}
                placeholder='{ "channel_input": "@example" }'
                className="w-full px-3 py-2 border rounded-md text-sm font-mono bg-background"
              />
            </div>
          )}
        </form>

        {/* Response Viewer */}
        {apiResponse !== null && (
          <div className="mt-4 space-y-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Response Payload
            </span>
            <pre className="p-4 bg-muted/50 rounded-lg text-xs font-mono overflow-x-auto max-h-96 border">
              {JSON.stringify(apiResponse, null, 2)}
            </pre>
          </div>
        )}
      </div>

      {/* Channel Quick Table */}
      <div className="p-6 border rounded-xl shadow-sm bg-card space-y-4">
        <h2 className="text-lg font-semibold">Registered Channels</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="border-b text-muted-foreground">
              <tr>
                <th className="pb-3 font-medium">Name</th>
                <th className="pb-3 font-medium">Channel ID</th>
                <th className="pb-3 font-medium">Subscribers</th>
                <th className="pb-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {channels.length === 0 ? (
                <tr>
                  <td colSpan="4" className="py-4 text-center text-muted-foreground">
                    No channels synchronized yet.
                  </td>
                </tr>
              ) : (
                channels.map((ch) => (
                  <tr key={ch.channel_id} className="hover:bg-muted/30">
                    <td className="py-3 font-medium flex items-center space-x-3">
                      {ch.profile_pic && (
                        <img
                          src={ch.profile_pic}
                          alt=""
                          className="w-7 h-7 rounded-full object-cover"
                        />
                      )}
                      <span>{ch.channel_name}</span>
                    </td>
                    <td className="py-3 font-mono text-xs text-muted-foreground">
                      {ch.channel_id}
                    </td>
                    <td className="py-3">{ch.sub_count?.toLocaleString()}</td>
                    <td className="py-3 text-right">
                      <button
                        onClick={() => handleDeleteChannel(ch.channel_id)}
                        className="text-destructive hover:underline text-xs font-medium"
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}