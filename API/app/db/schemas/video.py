from datetime import datetime
from pydantic import BaseModel, ConfigDict
# example of a pydantic schema/model 
# should have a file for every db table

class VideoResponse(BaseModel):
    id: str
    url: str
    title: str | None
    description: str | None
    channel_id: str | None
    published_at: datetime | None

    model_config = ConfigDict(from_attributes=True)