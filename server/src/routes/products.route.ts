import{
    getProducts,
    getCategoryIdProducts,
    getProductById,
    searchProducts,
} from '../controllers/products.controller.js'
import { Router } from 'express'

export const productsRouter=Router();

productsRouter.get('/',getProducts);
productsRouter.get("/search", searchProducts);
productsRouter.get('/:categoryId/products',getCategoryIdProducts);
productsRouter.get('/:id',getProductById);