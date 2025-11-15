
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
    def validate_url(value: str) -> bool:
        if not value:
            return False
        try:
            result = urlparse(value)
            return all([result.scheme, result.netloc])
        except:
            return False

    @staticmethod 
    def validate_country_code(value: str) -> bool:
        if not value: 
            return False
        try:
            return pycountry.countries.get(alpha_2=value) != None
        except:
            return False
    
    @staticmethod
    def validate_string(value: str, min_length: int, max_length: int) -> bool:
        if not value:
            return False
        try:
            return len(value) >= min_length and len(value) <= max_length
        except:
            return False
