
import re 
import pycountry
from urllib.parse import urlparse

class Validator:
    @staticmethod
    def validate_email(value: str) -> bool:
        if not value:
            return False
        try:
            pattern = r"^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$"
            return re.match(pattern, value) != None
        except:
            return False

    @staticmethod
    def validate_string(value: str, exact_length: int) -> bool:
        if not value:
            return False
        try:
            return len(value) == exact_length
        except:
            return False
