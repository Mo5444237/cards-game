
import re 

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
    def validate_string_min_length(value: str, min_length: int) -> bool:
        if min_length < 0:
            raise ValueError("Invalid length boundaries.")
        
        if not value:
            return False
        try:
            return min_length <= len(value)
        except:
            return False
