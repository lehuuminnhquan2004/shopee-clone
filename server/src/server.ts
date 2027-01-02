import express from 'express';
import cors from 'cors'
import {prisma} from './lib/prisma.js'
import { categoriesRouter } from './routes/categories.route.js';
import {productsRouter} from './routes/products.route.js'
import { authRouter } from './routes/auth.route.js';
import { userRouter } from './routes/user.route.js';
import { cartRouter } from "./routes/cart.route.js";
import cookieParser from "cookie-parser";
import { UPLOAD_DIR } from "./config/upload.js";
import { locationsRouter } from './routes/locations.route.js';
import { addressesRouter } from './routes/addresses.route.js';
import { checkoutRouter } from "./routes/checkout.route.js";
import { sellerRouter } from './routes/seller.route.js';
import { simulatedShippingRouter } from './routes/simulated-shipping.route.js';
import {orderRouter} from './routes/order.routes.js';
import { startAutoCompleteOrdersJob } from "./jobs/auto-complete-orders.job.js";
import { adminProductReviewRouter } from './routes/admin-product-review.route.js';
import { productReviewRouter } from './routes/product-review.route.js';
import { adminOrderReturnRouter } from './routes/admin-order-return.route.js';
import { adminPlatformWalletRouter } from './routes/admin-platform-wallet.route.js';
import { startExpireOrderReturnsJob } from './jobs/expire-order-returns.job.js';
import { startCleanupProductImagesJob } from './jobs/cleanup-product-images.job.js';

const app=express();
const PORT=3000;

app.use(
    cors({
        origin: 'http://localhost:5173',
        credentials: true,
    }),
);
app.use(express.json());
app.use(cookieParser());
app.use("/uploads",express.static(UPLOAD_DIR))

app.use('/api/categories',categoriesRouter);
app.use('/api/products',productsRouter);
app.use('/api/auth',authRouter);
app.use('/api/users',userRouter);
app.use("/api/cart", cartRouter);
app.use("/api/locations", locationsRouter);
app.use("/api/addresses", addressesRouter);
app.use("/api/checkout", checkoutRouter);
app.use("/api/seller", sellerRouter);
app.use("/api/simulated-shipping", simulatedShippingRouter);
app.use("/api/orders", orderRouter);
app.use("/api/admin/products", adminProductReviewRouter);
app.use("/api/orders", productReviewRouter);
app.use("/api/admin/platform-wallet", adminPlatformWalletRouter);
app.use("/api/admin", adminOrderReturnRouter)

app.get('/health/db',async (_req,res)=>{
  try{
    const userCount=await prisma.user.count();
    res.status(200).json({
      status: 'ok',
      database: 'connected',
      userCount,
    });
  }catch(error){
    res.status(502).json({
      status: 'error',
      message: 'Không thể truy vấn database'
    })
  }

})

app.listen(PORT,()=>{
    console.log(`Server is running at http://localhost:${PORT}`);
    startAutoCompleteOrdersJob();
    startExpireOrderReturnsJob();
    startCleanupProductImagesJob();
});
