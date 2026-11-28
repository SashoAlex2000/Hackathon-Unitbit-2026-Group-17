"""SQLAlchemy models (tables).

Every model must be imported here: `Base.metadata.create_all()` only creates the tables
of models that have been imported.
"""

from app.models.pensioner import Pensioner

__all__ = ["Pensioner"]
