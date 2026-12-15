import { useEffect, useState } from "react";
import { getCategories, getCategoryChildren } from "../../api/categoriesApi";
import { getApiErrorMessage } from "../../lib/api";
import type { CategoryChildOption } from "../../types/category";

type Props = {
    parentId?: string;
    onSelectLeaf: (id: string) => void;
};

export default function SellerCategoryPicker({
    parentId,
    onSelectLeaf,
}: Props) {
    const [options, setOptions] = useState<CategoryChildOption[] | null>(null);
    const [selectedId, setSelectedId] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [retry, setRetry] = useState(0);

    useEffect(() => {
        const controller = new AbortController();

        async function loadCategories() {
            try {
                const data = parentId
                    ? await getCategoryChildren(parentId, controller.signal)
                    : await getCategories(controller.signal);

                if (!controller.signal.aborted) setOptions(data);
            } catch (err) {
                if (!controller.signal.aborted) {
                    setError(getApiErrorMessage(err, "Không thể tải danh mục."));
                }
            }
        }

        void loadCategories();
        return () => controller.abort();
    }, [parentId, retry]);

    const selected = options?.find((option) => option.id === selectedId);

    if (error) {
        return (
            <div>
                <p role="alert">{error}</p>
                <button
                    type="button"
                    onClick={() => {
                        setError(null);
                        setRetry((value) => value + 1);
                    }}
                >
                    Tải lại danh mục
                </button>
            </div>
        );
    }

    if (options === null) {
        return <p role="status">Đang tải danh mục…</p>;
    }

    if (options.length === 0) {
        return <p>{parentId ? "Danh mục này chưa có mục con khả dụng." : "Chưa có danh mục."}</p>;
    }

    return (
        <div>
            <label>
                {parentId ? "Danh mục con" : "Danh mục cha"}
                <select
                    value={selectedId}
                    onChange={(event) => {
                        const id = event.target.value;
                        const option = options.find((item) => item.id === id);

                        setSelectedId(id);
                        onSelectLeaf(option?.isLeaf ? option.id : "");
                    }}
                >
                    <option value="">Chọn danh mục</option>
                    {options.map((option) => (
                        <option key={option.id} value={option.id}>
                            {option.name}
                        </option>
                    ))}
                </select>
            </label>

            {selected && !selected.isLeaf && (
                <SellerCategoryPicker
                    key={selected.id}
                    parentId={selected.id}
                    onSelectLeaf={onSelectLeaf}
                />
            )}
        </div>
    );
}