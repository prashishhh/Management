from django.contrib.auth.models import AbstractUser


class User(AbstractUser):
    @property
    def role(self):
        return "owner" if self.is_superuser else "staff"
