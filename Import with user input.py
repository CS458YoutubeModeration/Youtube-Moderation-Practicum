import json
from importlib import import_module
import requests

mysql_connector = import_module("mysql.connector")

api_key = "AIzaSyA1g0J6k5z8F3G9H2J4K5L6M7N8O9P0Q1R"
# user_text = input("Enter the ID of the video, channel youd like to insert, to insert all videos from a channel replace the UC in the channel's ID with UU:")
# api_add_all_videos = "https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&playlistId=" + user_text + "&maxResults=50&key=" + api_key
# api_add_video = "https://www.googleapis.com/youtube/v3/videos?part=snippet&id=" + user_text + "&key=" + api_key
# api_add_channel = "https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&id=" + user_text + "&key=" + api_key
# api_add_comments = "https://www.googleapis.com/youtube/v3/commentThreads?videoId=" + user_text + "&part=snippet,replies&key=" + api_key

payload = {}
headers = {}

# Creating connection object
mydb = mysql_connector.connect(
    host = "LocalHost",
    user = "root",
    password = "",
    database = "youtube_moderation_project"
)

# Creating an instance of 'cursor' class 
# which is used to execute the 'SQL' 
# statements in 'Python'
cursor = mydb.cursor()

def add_channel():
    # Sends request to API getting channel info using a user inputted channel ID
    user_text = input("Enter the ID of the video, channel youd like to insert, to insert all videos from a channel replace the UC in the channel's ID with UU:")
    api_add_channel = "https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&id=" + user_text + "&key=" + api_key
    response = requests.request("GET", api_add_channel, headers=headers, data=payload)
    
    # Retreieves request as JSON and extracts the relevant information
    page_json = json.loads(response.text)
    channel_id = page_json['items'][0]['id']
    channel_name = page_json['items'][0]['snippet']['title']
    channel_url = "youtube.com/" + page_json['items'][0]['snippet']['customUrl']
    video_count = page_json['items'][0]['statistics']['videoCount']
    subscriber_count = page_json['items'][0]['statistics']['subscriberCount']
    date_created = page_json['items'][0]['snippet']['publishedAt']
    profile_picture = page_json['items'][0]['snippet']['thumbnails']['default']['url']

    # Inserts channel information into the database
    sql_channel = "INSERT INTO channels (channel_id, channel_name, channel_url, video_count, subscriber_count, date_created, profile_picture) VALUES (%s, %s, %s, %s, %s, %s, %s) ON DUPLICATE KEY UPDATE subscriber_count = %s, video_count = %s, profile_picture = %s"
    val_channel = (channel_id, channel_name, channel_url, video_count, subscriber_count, date_created, profile_picture, subscriber_count, video_count, profile_picture)
    cursor.execute(sql_channel, val_channel)
    mydb.commit()

def add_video():
    # Sends request to API getting video info using a user inputted video ID
    user_text = input("Enter the ID of the video, channel youd like to insert, to insert all videos from a channel replace the UC in the channel's ID with UU:")
    api_add_video = "https://www.googleapis.com/youtube/v3/videos?part=snippet&id=" + user_text + "&key=" + api_key
    response = requests.request("GET", api_add_video, headers=headers, data=payload)
    # Retreieves request as JSON and extracts the relevant information
    page_json = json.loads(response.text)
    video_id = page_json["items"][0]['id']
    view_count = page_json["items"][0]['statistics']['viewCount']
    like_count = page_json["items"][0]['statistics']['likeCount']
    video_title = page_json["items"][0]['snippet']['title']
    channel_id = page_json["items"][0]['snippet']['channelId']
    video_url = "https://www.youtube.com/watch?v=" + page_json["items"][0]['id']
    date_uploaded = page_json["items"][0]['snippet']['publishedAt']

    # Inserts video information into the database
    sql_video = "INSERT INTO videos (video_id, video_title, channel_id, video_url, date_uploaded, view_count, like_count) VALUES (%s, %s, %s, %s, %s, %s, %s) ON DUPLICATE KEY UPDATE view_count = %s, like_count = %s"
    val_video = (video_id, video_title, channel_id, video_url, date_uploaded, view_count, like_count, view_count, like_count)
    cursor.execute(sql_video, val_video)
    mydb.commit()

def add_all_videos():
    # Sends request to API getting all videos from a channel using a user inputted channel hiddenplaylist ID (replace UC in channel ID with UU)
    user_text = input("Enter the ID of the video, channel youd like to insert, to insert all videos from a channel replace the UC in the channel's ID with UU:")
    api_add_all_videos = "https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&playlistId=" + user_text + "&maxResults=50&key=" + api_key
    response = requests.request("GET", api_add_all_videos, headers=headers, data=payload)
    #Retreieves request as JSON
    page_json = json.loads(response.text)
    total_data = page_json["items"]
    all_videos = page_json["items"]['snippet']['resourceId']['videoId']
    next_page = page_json.get("nextPageToken")

    # Loops through all pages of the API request to get all videos from the channel combining them into one JSON object
    while next_page:
        response = requests.request("GET", api_add_all_videos, headers=headers, data=payload, params={"pageToken": next_page})
        next_page = page_json.get("nextPageToken")
        page_json = json.loads(response.text)
        total_data += page_json["items"]
        all_videos += page_json["items"]['snippet']['resourceId']['videoId']
    # Gets the video ID of each video from the playlist in order to call the API to get the data for each video
    for items in total_data:
        video_id = items['snippet']['resourceId']['videoId']

        # Sends request to API getting video info
        for items in all_videos:
            if  items['snippet']['resourceId']['videoId'] == video_id:
                sub_response = requests.request("GET", api_add_video = "https://www.googleapis.com/youtube/v3/videos?part=snippet&id=" + video_id + "&key=" + api_key, headers=headers, data=payload, params={"pageToken": next_page})
                # Retreieves request as JSON and extracts the relevant information
                page_json = json.loads(sub_response.text)               
                view_count = page_json["items"]['statistics']['viewCount']
                like_count = page_json["items"]['statistics']['likeCount']
                video_title = items['snippet']['title']
                channel_id = items['snippet']['channelId']
                video_url = "https://www.youtube.com/watch?v=" + video_id
                date_uploaded = items['snippet']['publishedAt']
                
                # Inserts video information into the database
                sql_video = "INSERT INTO videos (video_id, video_title, channel_id, video_url, date_uploaded, view_count, like_count) VALUES (%s, %s, %s, %s, %s, %s, %s) ON DUPLICATE KEY UPDATE view_count = %s, like_count = %s"
                val_video = (video_id, video_title, channel_id, video_url, date_uploaded, view_count, like_count, view_count, like_count)
                cursor.execute(sql_video, val_video)
                mydb.commit()

def add_comments():
    # Sends request to API getting all comments from a video using a user inputted video ID
    user_text = input("Enter the ID of the video, channel youd like to insert, to insert all videos from a channel replace the UC in the channel's ID with UU:")
    api_add_comments = "https://www.googleapis.com/youtube/v3/commentThreads?videoId=" + user_text + "&part=snippet,replies&key=" + api_key
    response = requests.request("GET", api_add_comments, headers=headers, data=payload)
    # Retreieves request as JSON
    page_json = json.loads(response.text)
    next_page = page_json.get("nextPageToken")
    total_data = page_json["items"]

    # Loops through all pages of the API request to get all comments from the video combining them into one JSON object
    while next_page:
        response = requests.request("GET", api_add_comments, headers=headers, data=payload, params={"pageToken": next_page})
        next_page = page_json.get("nextPageToken")
        page_json = json.loads(response.text)
        total_data += page_json["items"]

    # Loops through all comments and inserts them into the database
    for items in total_data:
        comment_id = items['snippet']['topLevelComment']['id']
        video_id = items['snippet']['videoId']
        commenter_id = items['snippet']['topLevelComment']['snippet']['authorChannelId']['value']
        comment_text = items['snippet']['topLevelComment']['snippet']['textDisplay']
        like_count = items['snippet']['topLevelComment']['snippet']['likeCount']
        date_posted = items['snippet']['topLevelComment']['publishedAt']
        total_reply_count = items['snippet']['totalReplyCount']

        # Inserts comment information into the database
        sql_comment = "INSERT INTO comments (comment_id, video_id, commenter_id, comment_text, like_count, parent_comment_id, has_parent_comment, date_posted) VALUES (%s, %s, %s, %s, %s, %s, %s, %s) ON DUPLICATE KEY UPDATE comment_text = %s"
        val_comment = (comment_id, video_id, commenter_id, comment_text, like_count, "", False, date_posted, comment_text)
        cursor.execute(sql_comment, val_comment)
        mydb.commit()

        #loops through all replies to the comment and inserts them into the database
        if total_reply_count > 0:
            parent_comment_id = comment_id
            for reply in items['replies']['comments']: 
                if reply['snippet']['parentId'] == parent_comment_id:
                    reply_id = reply['id']
                    reply_text = reply['snippet']['textDisplay']
                    reply_like_count = reply['snippet']['likeCount']
                    reply_date_posted = reply['snippet']['publishedAt']

                    # Inserts reply information into the database
                    sql_reply = "INSERT INTO comments (comment_id, video_id, commenter_id, comment_text, like_count, parent_comment_id, has_parent_comment, date_posted) VALUES (%s, %s, %s, %s, %s, %s, %s, %s) ON DUPLICATE KEY UPDATE comment_text = %s"
                    val_reply = (reply_id, video_id, commenter_id, reply_text, reply_like_count, parent_comment_id, True, reply_date_posted, reply_text)
                    cursor.execute(sql_reply, val_reply)
                    mydb.commit()