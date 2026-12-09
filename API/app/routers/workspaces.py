# app/routers/workspaces.py
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select, func
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_account
from app.db.database import get_db
from app.db.models import (
    Account,
    Workspace,
    WorkspaceMember,
    WorkspaceChannel,
)
from app.db.schemas.workspace import (
    WorkspaceCreate,
    WorkspaceUpdate,
    WorkspaceResponse,
    WorkspaceListResponse,
    WorkspaceDetailResponse,
    PersonalKeyUseUpdate,
    YouTubeApiKeyUpdate,
    YouTubeApiKeyStatus,
)
from app.services.youtube_key_service import (
    get_api_key_status,
    set_workspace_api_key,
    validate_youtube_api_key,
)

router = APIRouter(prefix="/workspaces", tags=["Workspaces"])


def get_active_membership(
    db: Session,
    workspace_id: int,
    account_id: int,
) -> WorkspaceMember:
    membership = db.scalar(
        select(WorkspaceMember).where(
            WorkspaceMember.workspace_id == workspace_id,
            WorkspaceMember.account_id == account_id,
            WorkspaceMember.status == "active",
        )
    )

    if membership is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Workspace not found",
        )

    return membership


@router.get("", response_model=WorkspaceListResponse)
def get_workspaces(
    db: Session = Depends(get_db),
    current_account: Account = Depends(get_current_account),
):
    """
    Return all workspaces where the current account has active membership.
    """

    results = db.execute(
        select(Workspace, WorkspaceMember.role)
        .join(
            WorkspaceMember,
            WorkspaceMember.workspace_id == Workspace.id,
        )
        .where(
            WorkspaceMember.account_id == current_account.account_id,
            WorkspaceMember.status == "active",
        )
        .order_by(Workspace.created_at)
    ).all()

    workspaces = [
        WorkspaceResponse(
            id=workspace.id,
            name=workspace.name,
            owner_id=workspace.owner_id,
            role=role,
            created_at=workspace.created_at,
        )
        for workspace, role in results
    ]

    return WorkspaceListResponse(workspaces=workspaces)


@router.get("/{workspace_id}", response_model=WorkspaceDetailResponse)
def get_workspace(
    workspace_id: int,
    db: Session = Depends(get_db),
    current_account: Account = Depends(get_current_account),
):
    """
    Return details for a workspace the current account can access.
    """

    membership = get_active_membership(
        db,
        workspace_id,
        current_account.account_id,
    )

    result = db.execute(
        select(Workspace, Account.username)
        .join(Account, Account.account_id == Workspace.owner_id)
        .where(Workspace.id == workspace_id)
    ).first()

    if result is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Workspace not found",
        )

    workspace, owner_username = result

    member_count = db.scalar(
        select(func.count())
        .select_from(WorkspaceMember)
        .where(
            WorkspaceMember.workspace_id == workspace_id,
            WorkspaceMember.status == "active",
        )
    ) or 0

    channel_count = db.scalar(
        select(func.count())
        .select_from(WorkspaceChannel)
        .where(WorkspaceChannel.workspace_id == workspace_id)
    ) or 0

    return WorkspaceDetailResponse(
        id=workspace.id,
        name=workspace.name,
        owner_id=workspace.owner_id,
        role=membership.role,
        created_at=workspace.created_at,
        owner_username=owner_username,
        member_count=member_count,
        channel_count=channel_count,
    )


@router.post(
    "",
    response_model=WorkspaceResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_workspace(
    data: WorkspaceCreate,
    db: Session = Depends(get_db),
    current_account: Account = Depends(get_current_account),
):
    """
    Create a workspace and make the current account its owner.
    """

    workspace = Workspace(
        name=data.name,
        owner_id=current_account.account_id,
    )

    db.add(workspace)
    db.flush()

    membership = WorkspaceMember(
        workspace_id=workspace.id,
        account_id=current_account.account_id,
        role="owner",
        status="active",
    )

    db.add(membership)
    db.commit()
    db.refresh(workspace)

    return WorkspaceResponse(
        id=workspace.id,
        name=workspace.name,
        owner_id=workspace.owner_id,
        role=membership.role,
        created_at=workspace.created_at,
    )


@router.patch("/{workspace_id}", response_model=WorkspaceResponse)
def update_workspace(
    workspace_id: int,
    data: WorkspaceUpdate,
    db: Session = Depends(get_db),
    current_account: Account = Depends(get_current_account),
):
    """
    Rename a workspace. Only its owner can do this.
    """

    membership = get_active_membership(
        db,
        workspace_id,
        current_account.account_id,
    )

    if (
        membership.role != "owner"
        or membership.workspace_id != workspace_id
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the workspace owner can rename this workspace",
        )

    workspace = db.get(Workspace, workspace_id)

    if workspace is None or workspace.owner_id != current_account.account_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the workspace owner can rename this workspace",
        )

    workspace.name = data.name
    db.commit()
    db.refresh(workspace)

    return WorkspaceResponse(
        id=workspace.id,
        name=workspace.name,
        owner_id=workspace.owner_id,
        role=membership.role,
        created_at=workspace.created_at,
    )


def get_owned_workspace(
    db: Session,
    workspace_id: int,
    account_id: int,
) -> Workspace:
    membership = get_active_membership(db, workspace_id, account_id)
    workspace = db.get(Workspace, workspace_id)

    if (
        membership.role != "owner"
        or workspace is None
        or workspace.owner_id != account_id
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the workspace owner can manage the YouTube API key",
        )

    return workspace


@router.get(
    "/{workspace_id}/youtube-api-key",
    response_model=YouTubeApiKeyStatus,
)
def get_youtube_api_key_status(
    workspace_id: int,
    db: Session = Depends(get_db),
    current_account: Account = Depends(get_current_account),
):
    """
    Report whether the workspace has its own key. Never returns the key.
    Any active member may view the status.
    """
    get_active_membership(db, workspace_id, current_account.account_id)
    workspace = db.get(Workspace, workspace_id)

    if workspace is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Workspace not found",
        )

    return get_api_key_status(db, workspace, current_account.account_id)


@router.put(
    "/{workspace_id}/youtube-api-key/personal-key-use",
    response_model=YouTubeApiKeyStatus,
)
def set_personal_key_use(
    workspace_id: int,
    data: PersonalKeyUseUpdate,
    db: Session = Depends(get_db),
    current_account: Account = Depends(get_current_account),
):
    """
    Choose how the current account's personal key may be used in this
    workspace: "shared" (backup for anyone's scans), "own" (last resort for
    the account's own scans only) or "never".
    """
    membership = get_active_membership(
        db,
        workspace_id,
        current_account.account_id,
    )
    account = db.get(Account, current_account.account_id)

    if data.mode == "shared" and not account.youtube_api_key_encrypted:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Save a personal API key before sharing it.",
        )

    membership.personal_key_use = data.mode
    db.commit()

    workspace = db.get(Workspace, workspace_id)
    return get_api_key_status(db, workspace, current_account.account_id)


@router.put(
    "/{workspace_id}/youtube-api-key",
    response_model=YouTubeApiKeyStatus,
)
def set_youtube_api_key(
    workspace_id: int,
    data: YouTubeApiKeyUpdate,
    db: Session = Depends(get_db),
    current_account: Account = Depends(get_current_account),
):
    workspace = get_owned_workspace(
        db,
        workspace_id,
        current_account.account_id,
    )

    validate_youtube_api_key(data.api_key)
    set_workspace_api_key(workspace, data.api_key)
    db.commit()

    return get_api_key_status(db, workspace, current_account.account_id)


@router.delete(
    "/{workspace_id}/youtube-api-key",
    response_model=YouTubeApiKeyStatus,
)
def delete_youtube_api_key(
    workspace_id: int,
    db: Session = Depends(get_db),
    current_account: Account = Depends(get_current_account),
):
    workspace = get_owned_workspace(
        db,
        workspace_id,
        current_account.account_id,
    )

    workspace.youtube_api_key_encrypted = None
    db.commit()

    return get_api_key_status(db, workspace, current_account.account_id)
