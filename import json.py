import json
import requests
import mysql.connector

api_key = "AIzaSyA1g0J6k5z8F3G9H2J4K5L6M7N8O9P0Q1R"
api_add_all_videos = "https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&playlistId=UUbfYPyITQ-7l4upoX8nvctg&maxResults=50&key=" + api_key
api_add_video = "https://www.googleapis.com/youtube/v3/videos?part=snippet&id=UsGUjLjbovs&key=" + api_key
api_add_channel = "https://www.googleapis.com/youtube/v3/channels?part=snippet&id=UC6ysC3YUZbjScBKZlNLrmtQ&key=" + api_key
api_add_comments = "https://www.googleapis.com/youtube/v3/commentThreads?videoId=UsGUjLjbovs&part=snippet,replies&key=" + api_key

payload = {}
headers = {}

def add_channel():
    response = requests.request("GET", api_add_channel, headers=headers, data=payload)
    page_json = json.loads(response.text)
    channel_id = page_json['id']
    channel_name = page_json['snippet']['title']
    channel_url = "youtube.com/" + page_json['snippet']['customUrl']
    video_count = page_json['statistics']['videoCount']
    subscriber_count = page_json['statistics']['subscriberCount']
    date_created = page_json['snippet']['publishedAt']
    profile_picture = page_json['snippet']['thumbnails']['default']['url']
    sql_channel = "INSERT INTO channels (channel_id, channel_name, channel_url, video_count, subscriber_count, date_created, profile_picture) VALUES (%s, %s, %s, %s, %s, %s, %s) ON DUPLICATE KEY UPDATE subscriber_count = %s, video_count = %s, profile_picture = %s"
    val_channel = (channel_id, channel_name, channel_url, video_count, subscriber_count, date_created, profile_picture, subscriber_count, video_count, profile_picture)

def add_video():
    response = requests.request("GET", api_add_video, headers=headers, data=payload)
    page_json = json.loads(response.text)
    view_count = page_json["items"]['statistics']['viewCount']
    like_count = page_json["items"]['statistics']['likeCount']
    video_title = items['snippet']['title']
    channel_id = items['snippet']['channelId']
    video_url = "https://www.youtube.com/watch?v=" + video_id
    date_uploaded = items['snippet']['publishedAt']
    sql_video = "INSERT INTO videos (video_id, video_title, channel_id, video_url, date_uploaded, view_count, like_count) VALUES (%s, %s, %s, %s, %s, %s, %s) ON DUPLICATE KEY UPDATE view_count = %s, like_count = %s"
    val_video = (video_id, video_title, channel_id, video_url, date_uploaded, view_count, like_count, view_count, like_count)

def add_all_videos():
    response = requests.request("GET", api_add_all_videos, headers=headers, data=payload)
    page_json = json.loads(response.text)
    total_data = page_json["items"]
    all_videos = page_json["items"]['snippet']['resourceId']['videoId']

while next_page:
    next_page = page_json["nextpagetoken"]
    response = requests.request("GET", next_page, headers=headers, data=payload)
    page_json = json.loads(response.text)
    total_data += page_json["items"]
    all_videos += page_json["items"]['snippet']['resourceId']['videoId']

for items in total_data:
    video_id = items['snippet']['resourceId']['videoId']
 
    for video in all_videos:
        if video['id'] == video_id:
            sub_response = requests.request("GET", api_add_video, headers=headers, data=payload)
            page_json = json.loads(sub_response.text)
            view_count = page_json["items"]['statistics']['viewCount']
            like_count = page_json["items"]['statistics']['likeCount']
            video_title = items['snippet']['title']
            channel_id = items['snippet']['channelId']
            video_url = "https://www.youtube.com/watch?v=" + video_id
            date_uploaded = items['snippet']['publishedAt']
            sql_video = "INSERT INTO videos (video_id, video_title, channel_id, video_url, date_uploaded, view_count, like_count) VALUES (%s, %s, %s, %s, %s, %s, %s) ON DUPLICATE KEY UPDATE view_count = %s, like_count = %s"
            val_video = (video_id, video_title, channel_id, video_url, date_uploaded, view_count, like_count, view_count, like_count)
        

def add_comments():
    response = requests.request("GET", api_add_comments, headers=headers, data=payload)
    page_json = json.loads(response.text)
    next_page = page_json["nextpagetoken"]
    total_data = page_json["items"]
    comment_count = page_json["items"]['statistics']['commentCount']
    duration = page_json["items"]['contentDetails']['duration']


while next_page:
    next_page = page_json["nextpagetoken"]
    response = requests.request("GET", next_page, headers=headers, data=payload)
    page_json = json.loads(response.text)
    total_data += page_json["items"]

for items in total_data:
    comment_id = items['snippet']['topLevelComment']['id']
    video_id = items['snippet']['videoId']
    commenter_id = items['snippet']['topLevelComment']['snippet']['authorChannelId']['value']
    comment_text = items['snippet']['topLevelComment']['snippet']['textDisplay']
    like_count = items['snippet']['topLevelComment']['snippet']['likeCount']
    parent_comment_id = int()
    has_parent_comment = bool()
    date_posted = items['snippet']['topLevelComment']['publishedAt']

    sql_comment = "INSERT INTO comments (comment_id, video_id, commenter_id, comment_text, like_count, parent_comment_id, has_parent_comment, date_posted) VALUES (%s, %s, %s, %s, %s, %s, %s, %s) ON DUPLICATE KEY UPDATE comment_text = %s"
    val_comment = (comment_id, video_id, commenter_id, comment_text, like_count, parent_comment_id, has_parent_comment, date_posted, comment_text)