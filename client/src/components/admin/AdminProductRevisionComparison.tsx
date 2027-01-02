import type {
    AdminProductRevisionDetail,
    ProductRevisionContent,
} from "../../api/adminProductRevisionApi";
import "./AdminProductRevisionComparison.css";

type ChangedFields = {
    name: boolean;
    description: boolean;
    category: boolean;
    images: boolean;
};

type ColumnProps = {
    title: string;
    content: ProductRevisionContent;
    changed?: ChangedFields;
};

function RevisionColumn({ title, content, changed }: ColumnProps) {
    return (
        <section className="admin-revision-comparison__column">
            <h2>{title}</h2>

            <dl>
                <dt>Tên sản phẩm {changed?.name && <small>Đã thay đổi</small>}</dt>
                <dd>{content.name}</dd>

                <dt>Mô tả {changed?.description && <small>Đã thay đổi</small>}</dt>
                <dd className="admin-revision-comparison__description">
                    {content.description
                        ?? (changed?.description ? "Xóa mô tả" : "Chưa có mô tả")}
                </dd>

                <dt>Danh mục {changed?.category && <small>Đã thay đổi</small>}</dt>
                <dd>{content.category.name ?? `Không tìm thấy danh mục #${content.category.id}`}</dd>
            </dl>

            <h3>Ảnh chính {changed?.images && <small>Đã thay đổi</small>}</h3>

            {content.images.length === 0 ? (
                <p>Chưa có ảnh.</p>
            ) : (
                <ol className="admin-revision-comparison__images">
                    {content.images.map((url, index) => (
                        <li key={`${url}-${index}`}>
                            <img src={url} alt={`Ảnh sản phẩm ${index + 1}`} loading="lazy" />
                        </li>
                    ))}
                </ol>
            )}
        </section>
    );
}

export default function AdminProductRevisionComparison({
    detail,
}: {
    detail: AdminProductRevisionDetail;
}) {
    const { current, proposed } = detail;

    const changed: ChangedFields = {
        name: current.name !== proposed.name,
        description: current.description !== proposed.description,
        category: current.category.id !== proposed.category.id,
        images: current.images.length !== proposed.images.length
            || current.images.some((url, index) => url !== proposed.images[index]),
    };

    return (
        <div className="admin-revision-comparison">
            <RevisionColumn title="Nội dung đang áp dụng" content={current} />
            <RevisionColumn title="Nội dung đề xuất" content={proposed} changed={changed} />
        </div>
    );
}