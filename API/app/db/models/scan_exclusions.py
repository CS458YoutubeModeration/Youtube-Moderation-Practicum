class ScanExclusion(Base):
    __tablename__ = "scan_exclusions"

    id = mapped_column(Integer, primary_key=True)

    workspace_id = mapped_column(
        ForeignKey("workspaces.id"),
        nullable=False
    )

    exclusion_type = mapped_column(String(30), nullable=False)
    resource_id = mapped_column(String(255), nullable=False)

    created_by = mapped_column(ForeignKey("users.id"), nullable=False)
    created_at = mapped_column(DateTime, server_default=func.now())