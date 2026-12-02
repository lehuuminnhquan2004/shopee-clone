import type { Request, Response, NextFunction } from "express";

export function requireAdmin(
    req: Request,
    res: Response,
    next: NextFunction,
): void {
    if (!req.authUser) {
        res.status(401).json({
            code: "UNAUTHORIZED",
            message: "Vui lòng đăng nhập.",
        });
        return;
    }

    if (req.authUser.role !== "admin") {
        res.status(403).json({
            code: "ADMIN_REQUIRED",
            message: "Chỉ quản trị viên được sử dụng chức năng này.",
        });
        return;
    }

    next();
}