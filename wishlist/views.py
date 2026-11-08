from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from marketplace.models import Product
from .models import Wishlist
from .serializers import WishlistSerializer


class WishlistListView(APIView):
    """GET /api/wishlist"""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        qs = Wishlist.objects.filter(
            user=request.user,
            product__is_deleted=False,
            product__is_active=True,
            product__approval_status=Product.ApprovalStatus.APPROVED,
        ).select_related("product", "product__seller", "product__category")
        return Response(WishlistSerializer(qs, many=True).data)


class WishlistAddView(APIView):
    """POST /api/wishlist/add — { product }"""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        serializer = WishlistSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        product = serializer.validated_data["product"]
        obj, created = Wishlist.objects.get_or_create(user=request.user, product=product)
        return Response(
            {"detail": "Added to wishlist." if created else "Already in wishlist.", "id": obj.id},
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class WishlistRemoveView(APIView):
    """DELETE /api/wishlist/remove — { product }"""
    permission_classes = [permissions.IsAuthenticated]

    def delete(self, request):
        deleted, _ = Wishlist.objects.filter(user=request.user, product_id=request.data.get("product")).delete()
        return Response({"detail": "Removed." if deleted else "Not in wishlist."})
