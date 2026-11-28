"""SQLAlchemy models (tables).

Every model must be imported here: `Base.metadata.create_all()` only creates the tables
of models that have been imported.
"""

from app.models.pensioner import Pensioner
from app.models.user import User

__all__ = ["Pensioner", "User"]
