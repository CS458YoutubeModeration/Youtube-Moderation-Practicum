from pydantic import BaseModel, Field


class ChannelCreate(BaseModel):
    channel_input: str = Field(min_length=1, max_length=2048)