import os

# Base directory of the project
BASE_DIR = os.path.abspath(os.path.dirname(__file__))

class Config:
    """Configuration class for PARKSMART using SQLite."""

    # Secret Key
    SECRET_KEY = os.environ.get(
        "SECRET_KEY",
        "parksmart_super_secret_key_12345"
    )

    # SQLite Database Path
    DATABASE = os.path.join(BASE_DIR, "parksmart.db")

    # SQLAlchemy (if used anywhere in the project)
    SQLALCHEMY_DATABASE_URI = f"sqlite:///{DATABASE}"
    SQLALCHEMY_TRACK_MODIFICATIONS = False