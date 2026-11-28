from enum import StrEnum

from sqlalchemy import Enum


def pg_enum(enum_class: type[StrEnum], name: str) -> Enum:
    """A PostgreSQL enum type that stores the VALUES ("new"), not the Python names ("NEW")."""
    return Enum(enum_class, name=name, values_callable=lambda members: [member.value for member in members])
