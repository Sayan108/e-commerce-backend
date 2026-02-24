import CartModel from "./cart.model.js";
import { Messages } from "../../config/messages.js";
import UserModel from "../auth/user.model.js";
import ProductModel from "../products/product.model.js";

class CartController {
  toApiCartItem(cartItem, product) {
    if (!cartItem) return null;
    const title =
      cartItem.title ||
      cartItem.itemname ||
      product?.title ||
      product?.name ||
      "";
    const author = cartItem.author || product?.author || "";
    const image =
      cartItem.image ||
      cartItem.thumbnail ||
      product?.image ||
      product?.imageurl ||
      "";

    const payload = {
      id: (cartItem._id || cartItem.id || "").toString(),
      productId: (cartItem.productId || "").toString(),
      quantity: Number(cartItem.quantity || 0),
      price: Number(cartItem.price || 0),
      title,
      author,
      image,
    };

    if (product) {
      payload.product = ProductModel.toApiProduct(product);
    }

    return payload;
  }

  /* ===========================
     ✅ ADD TO CART
  ============================ */
  async addToCart(req, res) {
    try {
      const user = await UserModel.findById(req.user.id);
      if (!user) {
        return res.status(404).json({ message: "User not found " });
      }
      if (req.body.quantity <= 0) {
        return res
          .status(400)
          .json({ message: "Cart count can never be negative " });
      }
      const product = await ProductModel.getProductById(req.body.productId);
      if (!product) {
        return res.status(404).json({ message: "Product not found" });
      }
      const data = {
        userId: req.user.id,
        productId: req.body.productId,
        quantity: req.body.quantity || 1,
        title: req.body.title || product.title || product.name,
        author: req.body.author || product.author,
        image: req.body.image || product.image || product.imageurl,
        itemname: req.body.itemname || product.name,
        price: req.body.price || product.price,
      };

      const cartItem = await CartModel.addToCart(data);

      await UserModel.updateUser(req.user.id, {
        cartItemCount: user.cartItemCount + 1,
      });

      res.json({
        cartItem: this.toApiCartItem(cartItem, product),
        message: Messages.CART.ITEM_ADDED,
      });
    } catch (error) {
      res.status(500).json({
        error,
        message: Messages.CART.ERROR_ADD,
      });
    }
  }

  /* ===========================
     ✅ GET USER CART
  ============================ */
  async getCart(req, res) {
    try {
      const cart = await CartModel.getCartByUserId(req.user.id);

      const productIds = cart.map((item) => item.productId).filter(Boolean);
      const products = await ProductModel.getProductsByIds(productIds);
      const productMap = new Map(
        products.map((item) => [(item._id || item.id).toString(), item]),
      );

      const normalized = cart.map((item) =>
        this.toApiCartItem(
          item,
          productMap.get((item.productId || "").toString()),
        ),
      );

      res.json({
        cart: normalized,
        message: Messages.CART.FETCH_SUCCESS,
      });
    } catch (error) {
      res.status(500).json({
        error,
        message: Messages.CART.ERROR_FETCH,
      });
    }
  }

  /* ===========================
     ✅ UPDATE CART ITEM
  ============================ */
  async updateCart(req, res) {
    try {
      const { id } = req.params;
      const { quantity } = req.body;
      if (quantity <= 0) {
        return res
          .status(400)
          .json({ message: "Cart count can never be negative " });
      }

      const updated = await CartModel.updateCartItem(id, quantity);
      const product = await ProductModel.getProductById(updated?.productId);

      res.json({
        updated: this.toApiCartItem(updated, product),
        message: Messages.CART.UPDATED,
      });
    } catch (error) {
      res.status(500).json({
        error,
        message: Messages.CART.ERROR_UPDATE,
      });
    }
  }

  /* ===========================
     ✅ DELETE CART ITEM
  ============================ */
  async deleteCartItem(req, res) {
    try {
      const { id } = req.params;
      const user = await UserModel.findById(req.user.id);
      if (!user) {
        return res.status(404).json({ message: "User not found " });
      }

      await CartModel.deleteCartItem(id);

      res.json({
        message: Messages.CART.DELETED,
      });
      await UserModel.updateUser(req.user.id, {
        cartItemCount: user.cartItemCount + 1,
      });
    } catch (error) {
      res.status(500).json({
        error,
        message: Messages.CART.ERROR_DELETE,
      });
    }
  }

  /* ===========================
     ✅ CLEAR FULL CART
  ============================ */
  async clearCart(req, res) {
    try {
      await CartModel.clearCart(req.user.id);

      res.json({
        message: Messages.CART.CART_CLEARED,
      });
    } catch (error) {
      res.status(500).json({
        error,
        message: Messages.CART.ERROR_CLEAR,
      });
    }
  }
}

export default CartController;
