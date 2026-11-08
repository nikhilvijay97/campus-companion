from rest_framework.routers import DefaultRouter


class OptionalSlashRouter(DefaultRouter):
    """DefaultRouter whose routes accept an optional trailing slash.

    Generates regexes like ``^products/?$`` instead of ``^products/$`` so a
    request to either ``/api/products`` or ``/api/products/`` resolves to the
    same view. This keeps the API working regardless of which form a client
    uses, and also fixes browsers that cached the old ``APPEND_SLASH`` 301
    redirect (``/api/products`` -> ``/api/products/``), which would otherwise
    land on a 404 after the slashless routes were introduced.
    """

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        # DRF normalises trailing_slash to '/' or '' in __init__, so set the
        # regex fragment we actually want afterwards (used by get_urls()).
        self.trailing_slash = "/?"
