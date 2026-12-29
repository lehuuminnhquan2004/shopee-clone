import { Link, useNavigate, useParams } from "react-router";
import type { ProductDetailData } from '../types/product';
import { getProductById } from '../api/productsApi';
import { getApiErrorMessage } from '../lib/api';
import { useEffect, useState } from 'react';
import './ProductDetailPage.css'
import QuantityInput from '../components/cart/QuantityInput';
import AddToCartButton from '../components/cart/AddToCartButton';
import { useAuth } from "../auth/AuthContext";

export default function ProductDetailPage() {
    const { productId } = useParams();
    const [product, setProduct] = useState<ProductDetailData | null>(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [selectedImageId, setSelectedImageId] = useState<string | null>(null)
    const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>({})
    //So luong san pham
    const [quantity, setQuantity] = useState<number>(1);

    //State cho nut mua ngay
    const navigate = useNavigate();
    const { session } = useAuth();

    const [buyNowNotice, setBuyNowNotice] = useState<{
        productId: string;
        modelId: string | undefined;
        quantity: number;
        message: string;
    } | null>(null);

    useEffect(() => {
        let ignore = false
        if (!productId) return
        const id = productId

        async function loadProductDetail() {
            setLoading(true)
            setError(null)
            setProduct(null)
            setQuantity(1)
            setSelectedOptions({})
            setSelectedImageId(null)
            try {
                const data = await getProductById(id)
                if (!ignore) setProduct(data)
            } catch (err) {
                if (!ignore) {
                    setError(getApiErrorMessage(err, 'Không lấy được thông tin sản phẩm'))
                }
            } finally {
                if (!ignore) setLoading(false)
            }

        }
        loadProductDetail()
        return () => { ignore = true };

    }, [productId])

    const selectedOptionsId = product?.tiers.map((tier) => selectedOptions[tier.id]) ?? [];
    const hasSelectedAllOptions = selectedOptionsId.every((id) => id !== undefined);
    const selectedModel =
        product && hasSelectedAllOptions
            ? (product.models.find((item) => item.optionKey === selectedOptionsId.join('-')))
            : undefined
    const hasActiveModels = (product?.models.length ?? 0) > 0;
    const canShowPurchaseActions = hasActiveModels && (!hasSelectedAllOptions || Boolean(selectedModel));
    const visibleOptionIds = new Set(product?.models.flatMap((model) => model.optionKey.split('-')));

    const selectedGalleryImage = product?.images.find((image) => image.id === selectedImageId) ?? null
    const firstTier = product?.tiers[0];
    const selectedFirstOption = firstTier?.options.find(
        (option) => option.id === selectedOptions[firstTier.id],
    );
    const activeImageUrl = selectedGalleryImage?.url ?? selectedFirstOption?.imageUrl ?? product?.images[0]?.url
    const activeImage = product?.images.find((item) => item.url === activeImageUrl);

    //Tính số tồn kho của model
    const availableStock = selectedModel
        ? Math.max(0, selectedModel.inventory.stock - selectedModel.inventory.reservedStock)
        : 99;

    //Xử lý khi ấn nút mua ngay
    function handleBuyNow() {
        if (loading || !product || product.id !== productId) return;

        if (!session) {
            navigate("/auth");
            return;
        }

        function showError(message: string) {
            setBuyNowNotice({
                productId: product!.id,
                modelId: selectedModel?.id,
                quantity,
                message,
            });
        }

        setBuyNowNotice(null);

        if (!selectedModel) {
            showError(
                product.tiers.length > 0
                    ? "Vui lòng chọn đầy đủ phân loại sản phẩm."
                    : "Sản phẩm hiện chưa có mẫu sẵn để mua.",
            );
            return;
        }

        if (
            !Number.isInteger(quantity) ||
            quantity <= 0 ||
            quantity > 2147483647
        ) {
            showError("Vui lòng chọn số lượng hợp lệ.");
            return;
        }

        if (quantity > availableStock) {
            showError(
                availableStock === 0
                    ? "Biến thể đã hết hàng."
                    : `Biến thể hiện chỉ còn ${availableStock} sản phẩm.`,
            );
            return;
        }

        const params = new URLSearchParams({
            source: "buy_now",
            modelId: selectedModel.id,
            quantity: quantity.toString(),
        });

        navigate(`/checkout?${params.toString()}`);
    }

    // Giữ lỗi khi xử lý ấn nút mua ngay.
    const visibleBuyNowError =
        buyNowNotice?.productId === product?.id &&
            buyNowNotice?.modelId === selectedModel?.id &&
            buyNowNotice?.quantity === quantity
            ? buyNowNotice?.message
            : null;

    return (
        <section className='product-detail'>
            <div>
                <Link to={'/'}>Trang chủ</Link>
                {loading && <p>Loading...</p>}
                {!loading && error && <p>{error}</p>}
                {!loading && !error && product && (
                    <div className="product-detail-layout">
                        <div className="product-detail-gallery">
                            {activeImageUrl ? (
                                <img
                                    className='product-detail-main-image'
                                    src={activeImageUrl}
                                    alt={product.name} />
                            ) : (
                                <p>Sản phẩm chưa có ảnh</p>
                            )}

                            {product.images.length > 1 && (
                                <div className='product-detail-thumbnails' aria-label='Ảnh sản phẩm'>
                                    {product.images.map((image, index) => (
                                        <button
                                            key={image.id}
                                            className={`product-detail-thumbnail ${activeImage?.id === image.id ? "is-active" : ""}`}
                                            onClick={() => setSelectedImageId(image.id)}
                                            type='button'
                                            aria-label={`Xem ảnh ${index + 1}`}
                                            aria-pressed={selectedGalleryImage?.id === image.id}
                                        >
                                            <img src={image.url} alt="" />
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>

                        <div className="product-detail-info">
                            <h1>{product.name}</h1>
                            <p>
                                {product.ratingAvg} ★ | {product.ratingCount} đánh giá |
                                Đã bán {product.soldCount < 1000
                                    ? String(product.soldCount)
                                    : `${Math.floor(product.soldCount / 1000)}k+`}
                            </p>
                            {hasActiveModels && (
                                <p className="product-detail-price">
                                    {BigInt(selectedModel ? selectedModel.price : product.minPrice).toLocaleString('vi-VN')}₫
                                </p>
                            )}

                            {hasActiveModels && product.tiers.length > 0 && (
                                <div className='product-detail-variants'>
                                    {product.tiers.map((tier) => (
                                        <div key={tier.id} className='product-detail-variant-row'>
                                            <span className='product-detail-variant-label'>{tier.name}</span>
                                            <div className='product-detail-variant-options'>
                                                {tier.options.filter((option) => visibleOptionIds.has(option.id)).map((option) => {
                                                    const isSelected = option.id === selectedOptions[tier.id];
                                                    return (
                                                        <button
                                                            key={option.id}
                                                            type='button'
                                                            className={`product-detail-variant-option ${isSelected ? 'is-active' : ''}`}
                                                            aria-pressed={isSelected}
                                                            onClick={() => {
                                                                setSelectedOptions((previous) => ({
                                                                    ...previous,
                                                                    [tier.id]: option.id,
                                                                }))
                                                                if (tier.id === firstTier?.id) setSelectedImageId(null);
                                                                if (option.id !== selectedOptions[tier.id]) {
                                                                    setQuantity(1);
                                                                }
                                                            }}
                                                        >
                                                            {option.imageUrl && <img src={option.imageUrl} alt="" />}
                                                            <span>{option.value}</span>
                                                        </button>
                                                    )
                                                })}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                            {canShowPurchaseActions ? (
                                <>
                                    <span className='product-detail-variant-label'>{selectedModel ? `Số lượng trong kho: ${availableStock}` : "Số lượng"}</span>
                                    <QuantityInput
                                        value={quantity}
                                        onChange={setQuantity}
                                        max={availableStock}
                                        disabled={!selectedModel || availableStock <= 0}
                                    />
                                    <div className='product-detail-actions'>
                                        <AddToCartButton
                                            key={product.id}
                                            selectedModel={selectedModel}
                                            quantity={quantity}
                                            onResetQuantity={setQuantity}
                                            hasVariants={product.tiers.length > 0}
                                        />
                                        <button
                                            type="button"
                                            className="product-detail-actions-buy-now"
                                            onClick={handleBuyNow}
                                        >Mua ngay {BigInt(selectedModel ? selectedModel.price : product.minPrice).toLocaleString('vi-VN')}₫</button>
                                    </div>
                                </>
                            ) : (
                                <p role="status">{hasActiveModels ? "Phân loại này hiện không bán." : "Tạm ngừng bán"}</p>
                            )}
                            {visibleBuyNowError && (
                                <p role="alert">{visibleBuyNowError}</p>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </section>
    )
}
