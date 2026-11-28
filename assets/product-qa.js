"use strict";

/*
 BAZAR GHOR PRODUCT Q&A ENGINE 2.0
 DEMO ONLY.
 Browser storage is not a secure customer database.
*/

window.BazarGhorQA = (() => {

    const STORAGE_KEY = "bazar_ghor_product_qa_demo_v2";

    const demoQuestions = [
        {
            id: "QA-1001",
            product: "Smart Watch",
            customer: "Demo Customer A",
            question: "Does this watch support Bluetooth?",
            answer: "This is a sample answer. Check the actual product specifications.",
            status: "answered",
            helpful: 4,
            date: "2026-11-05T10:00:00.000Z"
        },
        {
            id: "QA-1002",
            product: "Wireless Earbuds",
            customer: "Demo Customer B",
            question: "Is a charging cable included?",
            answer: "",
            status: "pending",
            helpful: 1,
            date: "2026-11-12T10:00:00.000Z"
        },
        {
            id: "QA-1003",
            product: "Mobile Phone",
            customer: "Demo Customer C",
            question: "Is there a warranty?",
            answer: "Please check the product warranty information.",
            status: "answered",
            helpful: 7,
            date: "2026-11-18T10:00:00.000Z"
        }
    ];

    const clone = value => JSON.parse(JSON.stringify(value));

    const read = () => {
        try {
            const saved = localStorage.getItem(STORAGE_KEY);

            if (!saved) return clone(demoQuestions);

            const data = JSON.parse(saved);

            if (!Array.isArray(data)) return clone(demoQuestions);

            return data;

        } catch {
            return clone(demoQuestions);
        }
    };

    const write = data => {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    };

    const cleanText = (value, maxLength) => {
        const text = String(value || "").trim();

        if (!text || text.length > maxLength) {
            throw new Error("Please enter valid information.");
        }

        return text;
    };

    const getQuestions = filters => {

        let questions = read();

        if (filters && filters.status && filters.status !== "all") {
            questions = questions.filter(
                item => item.status === filters.status
            );
        }

        if (filters && filters.search) {
            const search = String(filters.search).toLowerCase();

            questions = questions.filter(item =>
                [
                    item.product,
                    item.customer,
                    item.question,
                    item.answer
                ].some(value =>
                    String(value || "").toLowerCase().includes(search)
                )
            );
        }

        return clone(questions);
    };

    const submitQuestion = ({ product, customer, question }) => {

        const record = {
            id: "QA-" + Date.now(),
            product: cleanText(product, 100),
            customer: cleanText(customer, 80),
            question: cleanText(question, 1000),
            answer: "",
            status: "pending",
            helpful: 0,
            date: new Date().toISOString()
        };

        const questions = read();

        questions.unshift(record);
        write(questions);

        return clone(record);
    };

    const answerQuestion = (id, answer) => {

        const cleanAnswer = cleanText(answer, 2000);
        const questions = read();

        const record = questions.find(item => item.id === id);

        if (!record) {
            throw new Error("Question not found.");
        }

        record.answer = cleanAnswer;
        record.status = "answered";

        write(questions);

        return clone(record);
    };

    const updateStatus = (id, status) => {

        if (!["pending", "answered", "rejected"].includes(status)) {
            throw new Error("Invalid question status.");
        }

        const questions = read();
        const record = questions.find(item => item.id === id);

        if (!record) {
            throw new Error("Question not found.");
        }

        if (status === "answered" && !record.answer.trim()) {
            throw new Error("Add an answer before marking it answered.");
        }

        record.status = status;
        write(questions);

        return clone(record);
    };

    const voteHelpful = id => {

        const questions = read();
        const record = questions.find(item => item.id === id);

        if (!record) {
            throw new Error("Question not found.");
        }

        record.helpful += 1;
        write(questions);

        return record.helpful;
    };

    const deleteQuestion = id => {

        const questions = read();
        const filtered = questions.filter(item => item.id !== id);

        if (filtered.length === questions.length) {
            throw new Error("Question not found.");
        }

        write(filtered);
        return true;
    };

    const getSummary = () => {

        const questions = read();

        return {
            total: questions.length,
            pending: questions.filter(
                item => item.status === "pending"
            ).length,
            answered: questions.filter(
                item => item.status === "answered"
            ).length,
            rejected: questions.filter(
                item => item.status === "rejected"
            ).length,
            helpfulVotes: questions.reduce(
                (sum, item) => sum + (Number(item.helpful) || 0),
                0
            )
        };
    };

    const exportCSV = () => {

        const rows = [
            ["ID", "Product", "Customer", "Question", "Answer", "Status", "Helpful Votes", "Date"],
            ...read().map(item => [
                item.id,
                item.product,
                item.customer,
                item.question,
                item.answer,
                item.status,
                item.helpful,
                item.date
            ])
        ];

        const escape = value =>
            '"' + String(value ?? "").replace(/"/g, '""') + '"';

        return rows
            .map(row => row.map(escape).join(","))
            .join("\r\n");
    };

    const resetDemo = () => {
        localStorage.removeItem(STORAGE_KEY);
    };

    return {
        getQuestions,
        submitQuestion,
        answerQuestion,
        updateStatus,
        voteHelpful,
        deleteQuestion,
        getSummary,
        exportCSV,
        resetDemo
    };

})();