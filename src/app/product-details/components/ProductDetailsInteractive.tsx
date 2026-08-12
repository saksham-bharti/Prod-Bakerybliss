'use client';

import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useRouter, useSearchParams } from 'next/navigation';
import ProductImageGallery from './ProductImageGallery';
import ProductInfo from './ProductInfo';
import ProductCustomization from './ProductCustomization';
import ProductTabs from './ProductTabs';
import CustomerReviews from './CustomerReviews';
import RelatedProducts from './RelatedProducts';
import SocialShare from './SocialShare';
import Icon from '@/components/ui/AppIcon';
import { useProducts } from '@/hooks/useProducts';
import { getReviewCardsForProduct, getReviewsForProduct, calculateRatingStats } from '@/services/reviews';
import type { Review as DatabaseReview } from '@/types/database';

interface ReviewCardType {
  id: string;
  customerName: string;
  customerImage?: string | null;
  customerImageAlt?: string | null;
  rating: number;
  date: string;
  comment: string;
  verified: boolean;
  helpful: number;
}

interface RelatedProduct {
  id: string;
  name: string;
  price: number;
  originalPrice?: number;
  image: string;
  imageAlt: string;
  rating: number;
  category: string;
}

const ProductDetailsInteractive = () => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isHydrated, setIsHydrated] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [showMobileShareLinks, setShowMobileShareLinks] = useState(false);
  const { user } = useAuth();
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [reviewEligible, setReviewEligible] = useState<boolean | null>(null);
  const [submittingReview, setSubmittingReview] = useState(false);
  const [newRating, setNewRating] = useState<number>(5);
  const [newComment, setNewComment] = useState<string>('');
  
  // Fetch products from database
  const { products: fetchedProducts, isLoading } = useProducts();

  useEffect(() => {
    setIsHydrated(true);
  }, []);

  // Use fetched products from database
  const allProducts = fetchedProducts;


  const [reviews, setReviews] = useState<DatabaseReview[]>([]);
  const [ratingStats, setRatingStats] = useState({
    averageRating: 0,
    totalReviews: 0,
    distribution: [
      { stars: 5, count: 0, percentage: 0 },
      { stars: 4, count: 0, percentage: 0 },
      { stars: 3, count: 0, percentage: 0 },
      { stars: 2, count: 0, percentage: 0 },
      { stars: 1, count: 0, percentage: 0 },
    ],
  });


  const productId = isHydrated ? searchParams.get('id') || '1' : '1';
  const currentProduct = allProducts.find((p) => p.id === productId) || allProducts[0];
  const currentUrl = isHydrated ?
  `${window.location.origin}/product-details?id=${productId}` :
  '';

  const shareLinks = currentProduct
    ? [
        {
          name: 'WhatsApp',
          icon: 'ChatBubbleLeftRightIcon',
          color: 'hover:text-[#25D366]',
          url: `https://wa.me/?text=${encodeURIComponent(`${currentProduct.name} - ${currentUrl}`)}`,
        },
      ]
    : [];

  const handleShare = (url: string) => {
    window.open(url, '_blank', 'width=600,height=400');
    setShowMobileShareLinks(false);
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(currentUrl);
      setShowMobileShareLinks(false);
    } catch (err) {
      console.error('Failed to copy link:', err);
    }
  };

  useEffect(() => {
    const loadReviews = async () => {
      if (!currentProduct?.id) return;
      
      // Fetch raw reviews to calculate stats
      const rawReviews = await getReviewsForProduct(currentProduct.id);
      setReviews(rawReviews);
      
      // Calculate rating stats from raw reviews
      const stats = calculateRatingStats(rawReviews);
      setRatingStats(stats);
    };

    loadReviews();
  }, [currentProduct?.id]);

  // check eligibility when user opens the review form
  useEffect(() => {
    if (!showReviewForm) return;
    const check = async () => {
      const token = localStorage.getItem('authToken');
      if (!token) {
        setReviewEligible(false);
        return;
      }
      try {
        const res = await fetch(`/api/reviews/eligibility?productId=${encodeURIComponent(currentProduct.id)}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const json = await res.json();
        setReviewEligible(res.ok ? Boolean(json?.eligible) : false);
      } catch (err) {
        setReviewEligible(false);
      }
    };
    check();
  }, [showReviewForm, currentProduct?.id]);

  // Update page title with product name
  useEffect(() => {
    if (currentProduct?.name) {
      document.title = `${currentProduct.name} - BakeryBliss`;
    }
    return () => {
      document.title = 'BakeryBliss';
    };
  }, [currentProduct?.name]);

  const mockRelatedProducts: RelatedProduct[] = allProducts
    .filter(p => p.id !== productId)
    .slice(0, 4)
    .map(p => ({
      id: p.id,
      name: p.name,
      price: p.price,
      originalPrice: p.originalPrice,
      image: p.images[0].url,
      imageAlt: p.images[0].alt,
      rating: p.rating,
      category: Array.isArray(p.category) ? p.category[0] : p.category
    }));

  const handleAddToCart = (customization: any) => {
    // Get the size and flavor labels from the product
    const sizeOption = currentProduct.sizes.find((s: any) => s.id === customization.size);
    const flavorOption = currentProduct.flavors.find((f: any) => f.id === customization.flavor);

    const cartItem = {
      id: currentProduct.id,
      name: currentProduct.name,
      image: currentProduct.images[0].url,
      alt: currentProduct.images[0].alt,
      price: customization.totalPrice / customization.quantity, // Price per item
      quantity: customization.quantity,
      size: sizeOption?.label || customization.size,
      flavor: flavorOption?.label || customization.flavor,
      customization: customization.specialInstructions || ''
    };

    const existingCart = JSON.parse(localStorage.getItem('cart') || '[]');
    existingCart.push(cartItem);
    localStorage.setItem('cart', JSON.stringify(existingCart));

    window.dispatchEvent(new Event('cartUpdated'));

    setShowSuccessModal(true);
    setTimeout(() => setShowSuccessModal(false), 3000);
  };
  
  // Shimmer bar component for loading skeleton
  const ShimmerBar = ({ className = '' }: { className?: string }) => (
    <div
      className={`rounded bg-gradient-to-r from-muted via-muted-foreground/10 to-muted bg-[length:1000px_100%] animate-shimmer ${className}`}
    />
  );

  if (!isHydrated || isLoading || allProducts.length === 0 || !currentProduct) {
    return (
      <div className="space-y-8 lg:space-y-12">
        {/* Main Product Section */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12">
          {/* Image gallery skeleton */}
          <div className="space-y-4">
            <ShimmerBar className="aspect-square rounded-lg" />
            <div className="flex gap-3">
              {[...Array(4)].map((_, i) => (
                <ShimmerBar key={i} className="w-20 h-20 rounded-md" />
              ))}
            </div>
          </div>
          {/* Product info skeleton */}
          <div className="space-y-6">
            <div className="space-y-3">
              <ShimmerBar className="h-4 w-24" />
              <ShimmerBar className="h-8 w-3/4" />
              <div className="flex items-center gap-2">
                <div className="flex gap-1">
                  {[...Array(5)].map((_, i) => (
                    <ShimmerBar key={i} className="w-4 h-4 rounded-full" />
                  ))}
                </div>
                <ShimmerBar className="h-4 w-20" />
              </div>
              <ShimmerBar className="h-7 w-28" />
            </div>
            <div className="space-y-2">
              <ShimmerBar className="h-4 w-full" />
              <ShimmerBar className="h-4 w-full" />
              <ShimmerBar className="h-4 w-2/3" />
            </div>
            <div className="space-y-3 pt-4">
              <ShimmerBar className="h-5 w-16" />
              <div className="flex gap-3">
                {[...Array(3)].map((_, i) => (
                  <ShimmerBar key={i} className="h-10 w-24 rounded-md" />
                ))}
              </div>
              <ShimmerBar className="h-5 w-16 mt-4" />
              <div className="flex gap-3">
                {[...Array(3)].map((_, i) => (
                  <ShimmerBar key={i} className="h-10 w-24 rounded-md" />
                ))}
              </div>
            </div>
            <ShimmerBar className="h-12 w-full rounded-md mt-6" />
          </div>
        </div>
        {/* Tabs skeleton */}
        <div>
          <div className="flex gap-4 border-b border-border pb-3 mb-6">
            {[...Array(3)].map((_, i) => (
              <ShimmerBar key={i} className="h-5 w-24" />
            ))}
          </div>
          <div className="space-y-3">
            <ShimmerBar className="h-4 w-full" />
            <ShimmerBar className="h-4 w-full" />
            <ShimmerBar className="h-4 w-3/4" />
          </div>
        </div>
      </div>);

  }

  return (
    <>
      <div className="space-y-8 lg:space-y-12">
        {/* Main Product Section */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12">
          <div className="space-y-6 lg:sticky lg:top-20 h-fit">
            <div className="relative">
              <div className="absolute left-3 top-3 z-20 lg:hidden">
                <div className="flex items-center gap-2 rounded-full bg-background/90 p-2 shadow-warm-md backdrop-blur-sm">
                  <button
                    type="button"
                    onClick={() => setShowMobileShareLinks((prev) => !prev)}
                    className="w-10 h-10 flex items-center justify-center rounded-full border border-border bg-card text-foreground shadow-sm transition-smooth focus:outline-none focus:ring-2 focus:ring-ring"
                    aria-label="Share product"
                  >
                    <Icon name="ShareIcon" size={18} className="text-primary" />
                  </button>
                  {showMobileShareLinks && (
                    <div className="flex items-center gap-2">
                      {shareLinks.map((link) => (
                        <button
                          key={link.name}
                          type="button"
                          onClick={() => handleShare(link.url)}
                          className={`w-10 h-10 flex items-center justify-center rounded-full border border-border bg-card transition-smooth focus:outline-none focus:ring-2 focus:ring-ring ${link.color}`}
                          aria-label={`Share on ${link.name}`}
                        >
                          <Icon name={link.icon as any} size={18} />
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={handleCopyLink}
                        className="w-10 h-10 flex items-center justify-center rounded-full border border-border bg-card text-foreground transition-smooth focus:outline-none focus:ring-2 focus:ring-ring hover:text-primary"
                        aria-label="Copy product link"
                      >
                        <Icon name="LinkIcon" size={18} />
                      </button>
                    </div>
                  )}
                </div>
              </div>
              <ProductImageGallery images={currentProduct.images} productName={currentProduct.name} />
            </div>
            <div className="hidden lg:block">
              <SocialShare productName={currentProduct.name} productUrl={currentUrl} />
            </div>
          </div>
          <div className="space-y-6">
            <ProductInfo
              name={currentProduct.name}
              price={currentProduct.price}
              originalPrice={currentProduct.originalPrice}
              rating={ratingStats.totalReviews > 0 ? ratingStats.averageRating : currentProduct.rating}
              reviewCount={ratingStats.totalReviews > 0 ? ratingStats.totalReviews : currentProduct.reviewCount}
              description={currentProduct.description}
              category={currentProduct.category}
              inStock={currentProduct.inStock} />

            <ProductCustomization
              sizes={currentProduct.sizes}
              flavors={currentProduct.flavors}
              basePrice={currentProduct.price}
              inStock={currentProduct.inStock}
              onAddToCart={handleAddToCart} />
          </div>
        </div>

        {/* Product Details Tabs */}
        <ProductTabs
          description={currentProduct.detailedDescription}
          ingredients={currentProduct.ingredients}
          nutrition={currentProduct.nutrition} />


        {/* Customer Reviews */}
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">Customer Reviews</h2>
          <div>
            <button
              onClick={() => setShowReviewForm(true)}
              className="px-3 py-1 bg-primary text-primary-foreground rounded-md"
            >
              Write a review
            </button>
          </div>
        </div>

        {(() => {
          // Convert raw reviews to ReviewCard format
          const reviewCards: ReviewCardType[] = reviews.map((review) => ({
            id: review.id,
            customerName: review.customer_name || 'Verified Customer',
            customerImage: review.customer_image_url || null,
            customerImageAlt: review.customer_name ? `${review.customer_name} profile picture` : null,
            rating: review.rating || 0,
            date: review.created_at ? new Date(review.created_at).toLocaleDateString('en-US') : '',
            comment: review.comment || '',
            verified: Boolean(review.profile_id),
            helpful: (review as any).helpful || 0,
          }));

          return (
            <CustomerReviews
              reviews={reviewCards}
              averageRating={ratingStats.averageRating}
              totalReviews={ratingStats.totalReviews}
              ratingDistribution={ratingStats.distribution}/>
          );
        })()}

        {/* Review Form Modal */}
        {showReviewForm && (
          <div className="fixed inset-0 z-modal flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm">
            <div className="bg-card rounded-lg shadow-warm-xl p-6 max-w-lg w-full">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold">Write a review</h3>
                <button onClick={() => setShowReviewForm(false)} className="text-muted-foreground">
                  Close
                </button>
              </div>

              {!user && (
                <p className="text-sm text-muted-foreground mb-4">Please sign in to submit a review.</p>
              )}

              {user && reviewEligible === false && (
                <p className="text-sm text-muted-foreground mb-4">You can only review items you've ordered.</p>
              )}

              {user && reviewEligible === true && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setSubmittingReview(true);
                    try {
                      const token = localStorage.getItem('authToken');
                      const res = await fetch('/api/reviews', {
                        method: 'POST',
                        headers: {
                          'Content-Type': 'application/json',
                          Authorization: `Bearer ${token}`,
                        },
                        body: JSON.stringify({ productId: currentProduct.id, rating: newRating, comment: newComment }),
                      });
                      const json = await res.json();
                      if (!res.ok) {
                        alert(json?.error || 'Could not submit review');
                        setSubmittingReview(false);
                        return;
                      }
                      // reload reviews
                      const rawReviews = await getReviewsForProduct(currentProduct.id);
                      setReviews(rawReviews);
                      const stats = calculateRatingStats(rawReviews);
                      setRatingStats(stats);
                      setShowReviewForm(false);
                    } catch (err) {
                      console.error('submit review error', err);
                      alert('Could not submit review');
                    } finally {
                      setSubmittingReview(false);
                    }
                  }}
                >
                  <div className="mb-3">
                    <label className="block caption text-muted-foreground mb-1">Rating</label>
                    <select title="Rating" aria-label="Rating" value={newRating} onChange={(e) => setNewRating(Number(e.target.value))} className="w-24">
                      {[5,4,3,2,1].map((r) => <option key={r} value={r}>{r} stars</option>)}
                    </select>
                  </div>
                  <div className="mb-3">
                    <label className="block caption text-muted-foreground mb-1">Comment</label>
                    <textarea title="Review comment" placeholder="Share your experience" value={newComment} onChange={(e) => setNewComment(e.target.value)} rows={4} className="w-full border border-border rounded p-2" />
                  </div>
                  <div className="flex gap-2 justify-end">
                    <button type="button" onClick={() => setShowReviewForm(false)} className="px-4 py-2 bg-muted rounded">Cancel</button>
                    <button type="submit" disabled={submittingReview} className="px-4 py-2 bg-primary text-primary-foreground rounded">{submittingReview ? 'Submitting...' : 'Submit Review'}</button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}


        {/* Related Products */}
        <RelatedProducts products={mockRelatedProducts} />
      </div>

      {/* Success Modal */}
      {showSuccessModal &&
      <div className="fixed inset-0 z-modal flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm animate-slide-in-from-top">
          <div className="bg-card rounded-lg shadow-warm-xl p-8 max-w-md w-full">
            <div className="flex flex-col items-center text-center">
              <div className="w-16 h-16 bg-success/10 rounded-full flex items-center justify-center mb-4">
                <Icon name="CheckCircleIcon" size={32} className="text-success" />
              </div>
              <h3 className="font-heading text-2xl text-foreground mb-2">Added to Cart!</h3>
              <p className="text-muted-foreground mb-6">
                Your item has been successfully added to the shopping cart.
              </p>
              <div className="flex gap-3 w-full">
                <button
                onClick={() => setShowSuccessModal(false)}
                className="flex-1 px-6 py-3 bg-background border border-border text-foreground rounded-md font-medium hover:bg-muted transition-smooth focus:outline-none focus:ring-3 focus:ring-ring">

                  Continue Shopping
                </button>
                <button
                onClick={() => router.push('/shopping-cart')}
                className="flex-1 px-6 py-3 bg-primary text-primary-foreground rounded-md font-medium hover:bg-primary/90 transition-smooth focus:outline-none focus:ring-3 focus:ring-ring focus:ring-offset-2">

                  View Cart
                </button>
              </div>
            </div>
          </div>
        </div>
      }
    </>);

};

export default ProductDetailsInteractive;